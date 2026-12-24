import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command } from '../../src/main/commands/command'
import { CommandBus } from '../../src/main/commands/command-bus'
import { createTestLibrary, dumpUserData, type TestLibrary } from '../helpers/database'

const addTag: Command<string, string> = {
  name: 'test.addTag',
  label: (name) => `Add tag ${name}`,
  apply: ({ rows }, name) => rows.insert('tags', { name }).id
}

const renameTag: Command<{ id: string; name: string }, null> = {
  name: 'test.renameTag',
  label: 'Rename tag',
  apply({ rows }, { id, name }) {
    rows.update('tags', id, { name })
    return null
  }
}

let library: TestLibrary
beforeEach(() => {
  library = createTestLibrary()
})

const tagNames = (): string[] =>
  (library.db.prepare('SELECT name FROM tags ORDER BY name').all() as { name: string }[]).map(
    ({ name }) => name
  )

describe('CommandBus', () => {
  it('undoes and redoes in order, leaving identical data', () => {
    const { bus, db } = library
    const empty = dumpUserData(db)
    const id = bus.execute(addTag, 'graphs')
    const added = dumpUserData(db)
    bus.execute(renameTag, { id, name: 'graph theory' })
    const renamed = dumpUserData(db)

    expect(bus.undo()).toBe('Rename tag')
    expect(dumpUserData(db)).toEqual(added)
    expect(bus.undo()).toBe('Add tag graphs')
    expect(dumpUserData(db)).toEqual(empty)
    expect(bus.undo()).toBeNull()

    expect(bus.redo()).toBe('Add tag graphs')
    expect(bus.redo()).toBe('Rename tag')
    expect(dumpUserData(db)).toEqual(renamed)
    expect(bus.redo()).toBeNull()
  })

  it('keeps the undo history when the app restarts', () => {
    library.bus.execute(addTag, 'graphs')
    const restarted = new CommandBus(library.db)
    expect(restarted.undoState()).toEqual({ undo: 'Add tag graphs', redo: null })
    restarted.undo()
    expect(tagNames()).toEqual([])
  })

  it('drops the redo branch after a new command', () => {
    const { bus } = library
    bus.execute(addTag, 'old')
    bus.undo()
    bus.execute(addTag, 'new')
    expect(bus.redo()).toBeNull()
    expect(tagNames()).toEqual(['new'])
    bus.undo()
    expect(tagNames()).toEqual([])
  })

  it('writes nothing when a command fails halfway', () => {
    const { bus } = library
    const failing: Command<null, never> = {
      name: 'test.failing',
      label: 'Fail',
      apply({ rows }) {
        rows.insert('tags', { name: 'half done' })
        throw new Error('stop')
      }
    }
    expect(() => bus.execute(failing, null)).toThrow('stop')
    expect(tagNames()).toEqual([])
    expect(bus.undoState().undo).toBeNull()
  })

  it('logs nothing when a command changes nothing', () => {
    const { bus } = library
    const id = bus.execute(addTag, 'same')
    bus.execute(renameTag, { id, name: 'same' })
    expect(bus.undoState().undo).toBe('Add tag same')
  })

  it('stops a command from writing around the row writer', () => {
    const sneaky: Command<null, null> = {
      name: 'test.sneaky',
      label: 'Sneak',
      apply({ db }) {
        db.prepare('DELETE FROM highlight_kinds').run()
        return null
      }
    }
    expect(() => library.bus.execute(sneaky, null)).toThrow(/RowWriter/)
  })

  it('rejects unknown columns', () => {
    const { bus } = library
    const id = bus.execute(addTag, 'x')
    const injected = { id, patch: { 'name = 1 --': 'x' } }
    const patchTag: Command<typeof injected, null> = {
      name: 'test.patch',
      label: 'Patch',
      apply({ rows }, input) {
        rows.update('tags', input.id, input.patch as object)
        return null
      }
    }
    expect(() => bus.execute(patchTag, injected)).toThrow(/Unknown column/)
  })

  it('tells listeners which tables changed and what comes next', () => {
    const { bus } = library
    const listener = vi.fn()
    bus.onChange(listener)
    bus.execute(addTag, 'a')
    bus.undo()
    expect(listener.mock.calls.map(([change]) => change)).toEqual([
      { tables: ['tags'], undoState: { undo: 'Add tag a', redo: null } },
      { tables: ['tags'], undoState: { undo: null, redo: 'Add tag a' } }
    ])
  })
})
