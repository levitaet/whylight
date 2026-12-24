import { Menu, type MenuItemConstructorOptions } from 'electron'
import type { UndoState } from '../shared/api'

interface MenuActions {
  undo(): void
  redo(): void
}

const describe = (action: string, label: string | null): string =>
  label ? `${action} ${label.charAt(0).toLowerCase()}${label.slice(1)}` : action

/** Rebuilt after every change, so Edit always names what undo will do. */
export function setAppMenu(state: UndoState, actions: MenuActions): void {
  const edit: MenuItemConstructorOptions[] = [
    {
      label: describe('Undo', state.undo),
      accelerator: 'Ctrl+Z',
      // The renderer handles the keys: inside a text field they undo typing instead.
      registerAccelerator: false,
      enabled: state.undo !== null,
      click: actions.undo
    },
    {
      label: describe('Redo', state.redo),
      accelerator: 'Ctrl+Y',
      registerAccelerator: false,
      enabled: state.redo !== null,
      click: actions.redo
    },
    { type: 'separator' },
    { role: 'cut' },
    { role: 'copy' },
    { role: 'paste' },
    { role: 'selectAll' }
  ]
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: 'File', submenu: [{ role: 'quit' }] },
      { label: 'Edit', submenu: edit },
      {
        label: 'View',
        submenu: [{ role: 'togglefullscreen' }, { type: 'separator' }, { role: 'toggleDevTools' }]
      }
    ])
  )
}
