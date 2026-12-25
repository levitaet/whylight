import type { Database } from 'better-sqlite3'
import type { Person, Venue } from '../../../shared/entities'
import type { PersonDetail, PersonSummary, VenueDetail, VenueSummary } from '../../../shared/views'
import { decodeRow } from '../row-codec'
import { PAPER_TITLE } from './papers'

/** Authors with at least one paper that isn't in the trash. */
export function listPeople(db: Database): PersonSummary[] {
  return db
    .prepare(
      `SELECT q.id, q.name, q.affiliation, count(DISTINCT p.id) AS paperCount
       FROM people q
       JOIN paper_authors a ON a.person_id = q.id AND a.deleted_at IS NULL
       JOIN papers p ON p.id = a.paper_id AND p.deleted_at IS NULL
       WHERE q.deleted_at IS NULL
       GROUP BY q.id ORDER BY q.family_name COLLATE NOCASE, q.name COLLATE NOCASE`
    )
    .all() as PersonSummary[]
}

export function getPerson(db: Database, id: string): PersonDetail {
  const row = db.prepare('SELECT * FROM people WHERE id = ?').get(id)
  if (!row) throw new Error('This author no longer exists')
  const papers = db
    .prepare(
      `SELECT p.id, ${PAPER_TITLE} AS title, p.year, coalesce(v.abbreviation, v.name) AS venue,
         a.position,
         (SELECT count(*) FROM paper_authors WHERE paper_id = p.id AND deleted_at IS NULL) AS authorCount
       FROM paper_authors a
       JOIN papers p ON p.id = a.paper_id AND p.deleted_at IS NULL
       LEFT JOIN venues v ON v.id = p.venue_id
       WHERE a.person_id = ? AND a.deleted_at IS NULL
       ORDER BY p.year DESC, title`
    )
    .all(id) as PersonDetail['papers']
  return { person: decodeRow<Person>(row), papers }
}

export function listVenues(db: Database): VenueSummary[] {
  return db
    .prepare(
      `SELECT v.id, v.name, v.abbreviation, count(*) AS paperCount
       FROM venues v JOIN papers p ON p.venue_id = v.id AND p.deleted_at IS NULL
       WHERE v.deleted_at IS NULL
       GROUP BY v.id ORDER BY v.name COLLATE NOCASE`
    )
    .all() as VenueSummary[]
}

export function getVenue(db: Database, id: string): VenueDetail {
  const row = db.prepare('SELECT * FROM venues WHERE id = ?').get(id)
  if (!row) throw new Error('This venue no longer exists')
  const papers = db
    .prepare(
      `SELECT p.id, ${PAPER_TITLE} AS title, p.year FROM papers p
       WHERE p.venue_id = ? AND p.deleted_at IS NULL ORDER BY p.year DESC, title`
    )
    .all(id) as VenueDetail['papers']
  return { venue: decodeRow<Venue>(row), papers }
}
