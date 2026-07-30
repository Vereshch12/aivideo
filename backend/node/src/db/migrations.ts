/**
 * Система миграций для PostgreSQL
 * Теперь SQL схемы в отдельных файлах, а не в коде
 */
import { Pool } from 'pg'
import fs from 'fs'
import path from 'path'
import pool from './postgres'

interface Migration {
	name: string
	file: string
}

/**
 * Получение списка миграций из папки migrations
 */
const getMigrations = (): Migration[] => {
	const migrationsDir = path.join(__dirname, '../../migrations')
	
	if (!fs.existsSync(migrationsDir)) {
		console.warn('⚠️  Migrations directory not found, skipping migrations')
		return []
	}

	const files = fs.readdirSync(migrationsDir)
		.filter(file => file.endsWith('.sql'))
		.sort()

	return files.map(file => ({
		name: file.replace('.sql', ''),
		file: path.join(migrationsDir, file),
	}))
}

/**
 * Проверка, применена ли миграция
 */
const isMigrationApplied = async (client: any, migrationName: string): Promise<boolean> => {
	try {
		// Создаем таблицу для отслеживания миграций если её нет
		await client.query(`
			CREATE TABLE IF NOT EXISTS schema_migrations (
				name VARCHAR(255) PRIMARY KEY,
				applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
			)
		`)

		const result = await client.query(
			'SELECT name FROM schema_migrations WHERE name = $1',
			[migrationName]
		)

		return result.rows.length > 0
	} catch (error) {
		console.error('Error checking migration:', error)
		return false
	}
}

/**
 * Отметка миграции как примененной
 */
const markMigrationApplied = async (client: any, migrationName: string): Promise<void> => {
	await client.query(
		'INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
		[migrationName]
	)
}

/**
 * Применение миграции
 */
const applyMigration = async (client: any, migration: Migration): Promise<void> => {
	const sql = fs.readFileSync(migration.file, 'utf-8')
	
	// Убираем комментарии из SQL
	const cleanSQL = sql
		.split('\n')
		.map(line => {
			const commentIndex = line.indexOf('--')
			if (commentIndex >= 0) {
				return line.substring(0, commentIndex).trim()
			}
			return line.trim()
		})
		.filter(line => line.length > 0 && !line.startsWith('--'))
		.join('\n')

	// Разбиваем на команды по точке с запятой
	const commands = cleanSQL
		.split(';')
		.map(cmd => {
			return cmd
				.split('\n')
				.map(line => line.trim())
				.filter(line => line.length > 0)
				.join(' ')
				.replace(/\s+/g, ' ')
				.trim()
		})
		.filter(cmd => cmd.length > 10)

	// Логируем только если это новая миграция
	for (const command of commands) {
		try {
			await client.query(command)
		} catch (error: any) {
			const errorMsg = error.message?.toLowerCase() || ''
			
			// Игнорируем только безопасные ошибки
			const isIgnorableError = 
				errorMsg.includes('already exists') ||
				errorMsg.includes('duplicate key') ||
				(errorMsg.includes('constraint') && errorMsg.includes('already exists')) ||
				errorMsg.includes('does not exist') // для DROP IF EXISTS

			if (!isIgnorableError) {
				console.error(`❌ Error in migration ${migration.name}:`, error.message)
				throw error
			}
		}
	}

	await markMigrationApplied(client, migration.name)
}

/**
 * Применение всех миграций
 */
export const runMigrations = async (): Promise<void> => {
	const client = await pool.connect()

	try {
		await client.query('BEGIN')

		const migrations = getMigrations()
		
		if (migrations.length === 0) {
			await client.query('COMMIT')
			return
		}

		for (const migration of migrations) {
			const applied = await isMigrationApplied(client, migration.name)
			
			if (applied) {
				continue
			}

			// Логируем только новые миграции
			console.log(`📝 Applying migration: ${migration.name}`)
			await applyMigration(client, migration)
		}

		await client.query('COMMIT')
	} catch (error) {
		await client.query('ROLLBACK')
		console.error('❌ Migration failed:', error)
		throw error
	} finally {
		client.release()
	}
}

