/**
 * Сервис для управления SSH туннелями к GPU серверам
 * Создает локальные порты для проксирования запросов к удаленным серверам
 */
import { spawn, ChildProcess } from 'child_process';
import { logger } from '../shared/logger/logger';
import net from 'net';

interface TunnelInfo {
	process: ChildProcess;
	localPort: number;
	serverId: string;
	createdAt: Date;
	lastUsed: Date;
}

class SshTunnelService {
	private tunnels: Map<string, TunnelInfo> = new Map();
	private portCounter = 9000; // Начинаем с порта 9000 для туннелей
	private readonly MAX_IDLE_TIME = 5 * 60 * 1000; // 5 минут бездействия

	/**
	 * Создание или получение существующего SSH туннеля
	 */
	async getTunnel(
		serverId: string,
		host: string,
		sshPort: number,
		username: string,
		password: string,
		remotePort: number = 8000
	): Promise<string> {
		const tunnelKey = `${serverId}-${host}-${remotePort}`;
		
		// Проверяем существующий туннель
		const existing = this.tunnels.get(tunnelKey);
		if (existing) {
			// Проверяем, что процесс еще жив
			if (existing.process.exitCode === null && !existing.process.killed) {
				existing.lastUsed = new Date();
				logger.info('Reusing existing SSH tunnel', {
					serverId,
					host,
					localPort: existing.localPort,
				});
				return `http://localhost:${existing.localPort}`;
			} else {
				// Процесс завершился, удаляем из кэша
				this.tunnels.delete(tunnelKey);
			}
		}

		// Создаем новый туннель
		const localPort = await this.findFreePort();
		
		logger.info('Creating SSH tunnel', {
			serverId,
			host,
			sshPort,
			remotePort,
			localPort,
		});

		// Создаем SSH туннель: ssh -L localPort:localhost:remotePort user@host
		// Используем sshpass для передачи пароля
		// Правильный синтаксис: sshpass -p 'password' ssh [options]
		const sshOptions = [
			'-L',
			`${localPort}:localhost:${remotePort}`, // Проксируем localhost:8000 на удаленном сервере
			'-N', // Не выполнять команды, только туннель
			'-f', // Запуск в фоне
			'-o', 'StrictHostKeyChecking=no',
			'-o', 'UserKnownHostsFile=/dev/null',
			'-o', 'LogLevel=ERROR',
			'-o', 'ConnectTimeout=10',
			'-o', 'ServerAliveInterval=60',
			'-o', 'ServerAliveCountMax=3',
			'-p', String(sshPort),
			`${username}@${host}`,
		];

		// Используем sshpass для передачи пароля
		// spawn правильно обрабатывает аргументы, экранирование не нужно
		const command = 'sshpass';
		const args = ['-p', password, 'ssh', ...sshOptions];

		return new Promise((resolve, reject) => {
			let resolved = false;
			const process = spawn(command, args, {
				stdio: ['ignore', 'ignore', 'pipe'],
				detached: false,
			});

			let stderr = '';
			let hasError = false;
			
			process.stderr?.on('data', (data) => {
				const output = data.toString();
				stderr += output;
				// Проверяем критические ошибки
				if (output.includes('Permission denied') || 
					output.includes('Connection refused') || 
					output.includes('Could not resolve hostname') ||
					output.includes('Authentication failed')) {
					hasError = true;
					logger.error('SSH tunnel error detected', {
						serverId,
						host,
						error: output.trim(),
					});
					// Не прерываем сразу, даем время для установки соединения
					setTimeout(() => {
						if (!resolved && hasError) {
							reject(new Error(`SSH tunnel failed: ${stderr.substring(0, 200)}`));
						}
					}, 2000);
				}
			});

			// С флагом -f родительский процесс завершается с кодом 0 после форка,
			// дочерний процесс продолжает работать в фоне - это нормально
			// Проверяем только наличие ошибок в stderr и доступность порта
			process.on('exit', (code) => {
				if (resolved) return;
				
				// Если код не 0 и не null - это ошибка
				if (code !== 0 && code !== null) {
					const errorMsg = stderr || `SSH process exited with code ${code}`;
					logger.error('SSH tunnel process exited with error', {
						serverId,
						host,
						exitCode: code,
						error: errorMsg.substring(0, 200),
					});
					reject(new Error(`SSH tunnel failed: ${errorMsg.substring(0, 200)}`));
				}
				// Если код 0 - это нормальный fork, проверяем порт через таймаут
			});

			// Ждем установки туннеля и проверяем порт
			// С флагом -f процесс форкается, поэтому проверяем только порт
			const checkPort = async (attempt: number = 1) => {
				if (resolved) return;
				
				const isListening = await this.checkPort(localPort);
				if (isListening) {
					resolved = true;
					// Сохраняем информацию о туннеле (процесс уже может быть завершен, это нормально)
					const tunnelInfo: TunnelInfo = {
						process, // Может быть уже завершен, но это нормально для -f
						localPort,
						serverId,
						createdAt: new Date(),
						lastUsed: new Date(),
					};
					this.tunnels.set(tunnelKey, tunnelInfo);
					
					logger.info('SSH tunnel created successfully', {
						serverId,
						host,
						localPort,
						remotePort,
					});

					resolve(`http://localhost:${localPort}`);
				} else if (attempt < 5) {
					// Пробуем еще раз через 500мс
					setTimeout(() => checkPort(attempt + 1), 500);
				} else {
					// После 5 попыток (2.5 секунды) считаем что туннель не создался
					if (!resolved) {
						reject(new Error(`SSH tunnel failed: port ${localPort} is not listening after ${attempt} attempts`));
					}
				}
			};

			// Начинаем проверку порта через 1 секунду после запуска
			setTimeout(() => {
				if (!resolved) {
					checkPort();
				}
			}, 1000);
		});
	}

	/**
	 * Поиск свободного порта
	 */
	private async findFreePort(): Promise<number> {
		return new Promise((resolve, reject) => {
			const server = net.createServer();
			server.listen(0, () => {
				const port = (server.address() as net.AddressInfo)?.port;
				server.close(() => {
					if (port) {
						resolve(port);
					} else {
						reject(new Error('Could not find free port'));
					}
				});
			});
			server.on('error', reject);
		});
	}

	/**
	 * Проверка, что порт слушается
	 */
	private async checkPort(port: number): Promise<boolean> {
		return new Promise((resolve) => {
			const socket = net.createConnection({ port, host: 'localhost' }, () => {
				socket.destroy();
				resolve(true);
			});
			socket.on('error', () => {
				resolve(false);
			});
			socket.setTimeout(1000, () => {
				socket.destroy();
				resolve(false);
			});
		});
	}

	/**
	 * Закрытие туннеля
	 */
	closeTunnel(serverId: string, host: string, remotePort: number = 8000): void {
		const tunnelKey = `${serverId}-${host}-${remotePort}`;
		const tunnel = this.tunnels.get(tunnelKey);
		if (tunnel) {
			logger.info('Closing SSH tunnel', {
				serverId,
				host,
				localPort: tunnel.localPort,
			});
			tunnel.process.kill();
			this.tunnels.delete(tunnelKey);
		}
	}

	/**
	 * Очистка неиспользуемых туннелей
	 */
	cleanupIdleTunnels(): void {
		const now = new Date();
		for (const [key, tunnel] of this.tunnels.entries()) {
			const idleTime = now.getTime() - tunnel.lastUsed.getTime();
			if (idleTime > this.MAX_IDLE_TIME) {
				logger.info('Cleaning up idle SSH tunnel', {
					serverId: tunnel.serverId,
					localPort: tunnel.localPort,
					idleTime: Math.round(idleTime / 1000),
				});
				tunnel.process.kill();
				this.tunnels.delete(key);
			}
		}
	}

	/**
	 * Закрытие всех туннелей
	 */
	closeAllTunnels(): void {
		for (const [key, tunnel] of this.tunnels.entries()) {
			tunnel.process.kill();
			this.tunnels.delete(key);
		}
		logger.info('All SSH tunnels closed');
	}
}

// Запускаем периодическую очистку неиспользуемых туннелей
const sshTunnelService = new SshTunnelService();

// Очистка каждые 2 минуты
setInterval(() => {
	sshTunnelService.cleanupIdleTunnels();
}, 2 * 60 * 1000);

// Закрываем все туннели при завершении процесса
process.on('SIGTERM', () => {
	sshTunnelService.closeAllTunnels();
});

process.on('SIGINT', () => {
	sshTunnelService.closeAllTunnels();
});

export default sshTunnelService;
