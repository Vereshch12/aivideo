import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios';

// В production используем относительный путь (через Nginx), в development - localhost
const API_BASE_URL =
	process.env.NEXT_PUBLIC_API_URL ||
	(typeof window !== 'undefined' && window.location.hostname !== 'localhost'
		? '' // Относительный путь для production
		: 'http://localhost:3000'); // Только для localhost development

class ApiClient {
	private lastTokenRefresh = 0;
	private client: AxiosInstance;
	private isRefreshing = false;
	private pendingRequests: Array<(success: boolean) => void> = [];

	constructor() {
		// Переопределяем console методы для замены ошибок 401 на простое сообщение
		if (typeof window !== 'undefined') {
			const publicEndpoints = ['/api/feed', '/api/search', '/api/posts/', '/api/auth/me', '/api/feed/view', '/api/auth/refresh'];
			const originalError = console.error;
			const originalWarn = console.warn;
			const originalLog = console.log;
			
			// Функция для проверки, нужно ли заменять ошибку
			const shouldReplaceError = (args: any[]): boolean => {
				const firstArg = args[0];
				
				// Проверяем AxiosError
				if (firstArg?.isAxiosError && firstArg.response?.status === 401) {
					const url = firstArg.config?.url || firstArg.request?.responseURL || '';
					return publicEndpoints.some(endpoint => url.includes(endpoint));
				}
				
				// Проверяем все аргументы на наличие URL и 401
				const allArgsStr = args.map(arg => {
					if (typeof arg === 'string') return arg;
					if (arg?.toString) return arg.toString();
					return '';
				}).join(' ');
				
				if ((allArgsStr.includes('401') || allArgsStr.includes('Unauthorized')) && 
					publicEndpoints.some(endpoint => allArgsStr.includes(endpoint))) {
					return true;
				}
				
				// Проверяем, является ли это HTTP ошибкой из браузера (GET/POST ... 401)
				if ((allArgsStr.includes('GET') || allArgsStr.includes('POST')) && 
					allArgsStr.includes('401') && 
					publicEndpoints.some(endpoint => allArgsStr.includes(endpoint))) {
					return true;
				}
				
				return false;
			};
			
			console.error = (...args: any[]) => {
				if (shouldReplaceError(args)) {
					originalError('Не авторизирован пользователь');
					return;
				}
				originalError.apply(console, args);
			};
			
			console.warn = (...args: any[]) => {
				if (shouldReplaceError(args)) {
					originalWarn('Не авторизирован пользователь');
					return;
				}
				originalWarn.apply(console, args);
			};
			
			// Также перехватываем console.log на случай, если ошибки логируются через него
			console.log = (...args: any[]) => {
				if (shouldReplaceError(args)) {
					originalLog('Не авторизирован пользователь');
					return;
				}
				originalLog.apply(console, args);
			};
			
			// Перехватываем глобальные ошибки
			window.addEventListener('error', (event) => {
				const message = event.message || '';
				if ((message.includes('401') || message.includes('Unauthorized')) && 
					publicEndpoints.some(endpoint => message.includes(endpoint))) {
					event.preventDefault();
					originalError('Не авторизирован пользователь');
				}
			}, true);
		}
		
		this.client = axios.create({
			baseURL: API_BASE_URL,
			headers: {
				'Content-Type': 'application/json',
			},
			withCredentials: true,
		});


		// Добавляем перехватчик для добавления токена к запросам
		this.client.interceptors.request.use(
			config => {
				return config;
			},
			error => {
				return Promise.reject(error);
			}
		);

		// Перехватчик для обработки ошибок
		this.client.interceptors.response.use(
			res => res,
			async (error: AxiosError) => {
				const originalRequest = error.config as AxiosRequestConfig & {
					_retry?: boolean;
				};
				if (
					originalRequest.url?.includes('/api/auth/refresh') ||
					originalRequest.url?.includes('/api/auth/login')
				) {
					return Promise.reject(error);
				}
				if (error.response?.status === 401 && !originalRequest._retry) {
					// Не обрабатываем 401 для публичных эндпоинтов (фиды, поиск, посты)
					// Эти эндпоинты доступны без авторизации
					// Также не редиректим для /api/auth/me - это нормально, если пользователь не авторизован
					const url = originalRequest.url || '';
					const publicEndpoints = ['/api/feed', '/api/search', '/api/posts/', '/api/auth/me', '/api/feed/view'];
					const isPublicEndpoint = publicEndpoints.some(endpoint => 
						url.includes(endpoint)
					);
					
					if (isPublicEndpoint) {
						// Для публичных эндпоинтов создаем "тихую" ошибку, которая не будет логироваться
						// Это нормальное поведение для неавторизованных пользователей
						const silentError = new Error() as any;
						silentError.response = error.response;
						silentError.config = error.config;
						silentError.isAxiosError = true;
						silentError.silent = true; // Флаг для подавления логирования
						// Подавляем стандартное логирование браузером
						Object.defineProperty(silentError, 'message', {
							value: '',
							writable: false,
							enumerable: false,
							configurable: false
						});
						return Promise.reject(silentError);
					}
					
					console.log('[API Client] Private endpoint 401, attempting token refresh:', url);

					originalRequest._retry = true;

					if (!this.isRefreshing) {
						this.isRefreshing = true;
						try {
							await this.client.post('/api/auth/refresh', {});
							this.isRefreshing = false;
							this.pendingRequests.forEach(cb => cb(true));
							this.pendingRequests = [];
							return this.client(originalRequest);
						} catch (refreshErr) {
							this.isRefreshing = false;
							this.pendingRequests.forEach(cb => cb(false));
							this.pendingRequests = [];
							// Не редиректим если уже на странице логина
							if (
								typeof window !== 'undefined' &&
								!window.location.pathname.startsWith('/login')
							) {
								window.location.href = '/login';
							}
							return Promise.reject(refreshErr);
						}
					} else {
						return new Promise((resolve, reject) => {
							this.pendingRequests.push((success: boolean) => {
								if (success) {
									resolve(this.client(originalRequest));
								} else {
									reject(error);
								}
							});
						});
					}
				}

				return Promise.reject(error);
			}
		);
	}
	public notifyAuthenticated() {
		this.lastTokenRefresh = Date.now();
		if (this.isRefreshing) {
			this.pendingRequests.forEach(cb => cb(true));
			this.pendingRequests = [];
			this.isRefreshing = false;
		}
	}

	async get<T>(endpoint: string, retries = 3): Promise<T> {
		let lastError: any;
		for (let attempt = 0; attempt <= retries; attempt++) {
			try {
				const response = await this.client.get<T>(endpoint);
				return response.data;
			} catch (error: any) {
				lastError = error;
				// Для 503 и 504 ошибок делаем retry с задержкой
				// 504 Gateway Timeout - это временная ошибка Nginx, нужно повторить
				if ((error?.response?.status === 503 || error?.response?.status === 504) && attempt < retries) {
					const delay = Math.min(1000 * Math.pow(2, attempt), 5000); // Exponential backoff, max 5s
					await new Promise(resolve => setTimeout(resolve, delay));
					continue;
				}
				// Для других ошибок пробрасываем сразу
				throw error;
			}
		}
		throw lastError;
	}

	async post<T>(endpoint: string, data: any, config?: any, retries = 3): Promise<T> {
		let lastError: any;
		for (let attempt = 0; attempt <= retries; attempt++) {
			try {
				// If data is FormData, don't set Content-Type header (let browser set it with boundary)
				const requestConfig =
					data instanceof FormData
						? {
								...config,
								headers: { ...config?.headers, 'Content-Type': undefined },
						  }
						: config;
				const response = await this.client.post<T>(endpoint, data, requestConfig);
				return response.data;
			} catch (error: any) {
				lastError = error;
				// Для 503 и 504 ошибок делаем retry с задержкой
				// 504 Gateway Timeout - это временная ошибка Nginx, нужно повторить
				if ((error?.response?.status === 503 || error?.response?.status === 504) && attempt < retries) {
					const delay = Math.min(1000 * Math.pow(2, attempt), 5000); // Exponential backoff, max 5s
					await new Promise(resolve => setTimeout(resolve, delay));
					continue;
				}
				// Для других ошибок пробрасываем сразу
				throw error;
			}
		}
		throw lastError;
	}

	async put<T>(endpoint: string, data: any, config?: any): Promise<T> {
		try {
			const response = await this.client.put<T>(endpoint, data, config);
			return response.data;
		} catch (error) {
			throw error;
		}
	}

	async patch<T>(endpoint: string, data: any, config?: any): Promise<T> {
		try {
			const response = await this.client.patch<T>(endpoint, data, config);
			return response.data;
		} catch (error) {
			throw error;
		}
	}

	async delete<T>(endpoint: string): Promise<T> {
		try {
			const response = await this.client.delete<T>(endpoint);
			return response.data;
		} catch (error) {
			throw error;
		}
	}

	async isAuthenticated(): Promise<boolean> {
		try {
			const res = await this.get<{ success: boolean }>('/api/auth/me');
			return !!res && (res as any).success === true;
		} catch {
			return false;
		}
	}
}

export const apiClient = new ApiClient();
