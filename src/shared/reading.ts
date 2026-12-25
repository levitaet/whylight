import type { QuestionStatus, ReadingStatus } from './entities'

export const READING_STATUS_LABELS: Record<ReadingStatus, string> = {
  inbox: 'Inbox',
  to_read: 'To read',
  reading: 'Reading',
  read: 'Read',
  revisit: 'Revisit',
  set_aside: 'Set aside'
}

export const QUESTION_STATUS_LABELS: Record<QuestionStatus, string> = {
  open: 'Open',
  answered: 'Answered',
  dropped: 'Dropped'
}
