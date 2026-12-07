import { z } from 'zod'
import { migrateProgress, STORAGE_VERSION, type ProgressData } from './progress'

/**
 * 기록 내보내기·가져오기 (폰 ↔ 맥 옮기기용).
 * 파일 형식: { app: "ipe-quiz", format: STORAGE_VERSION, exportedAt: ISO, data: ProgressData }
 */
export const BackupSchema = z.object({
  app: z.literal('ipe-quiz'),
  format: z.number().int().min(0),
  exportedAt: z.string(),
  data: z.record(z.string(), z.unknown()),
})

export function makeBackup(data: ProgressData, now: Date = new Date()): string {
  return JSON.stringify(
    {
      app: 'ipe-quiz',
      format: STORAGE_VERSION,
      exportedAt: now.toISOString(),
      data: { ...data, lastBackupAt: now.toISOString() },
    },
    null,
    1,
  )
}

export function parseBackup(text: string): ProgressData {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('JSON 파일이 아니에요')
  }
  const parsed = BackupSchema.safeParse(json)
  if (!parsed.success) throw new Error('ipe-quiz 기록 파일이 아니에요')
  if (parsed.data.format > STORAGE_VERSION) throw new Error('더 새 버전에서 만든 기록이에요. 사이트를 새로 고친 뒤 다시 가져와 주세요')
  return migrateProgress(parsed.data.data, parsed.data.format)
}

export function backupFileName(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `ipe-quiz-기록-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`
}
