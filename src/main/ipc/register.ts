import { ipcMain, type WebContents } from 'electron'
import {
  COMMAND_CHANNEL,
  eventChannel,
  SERVICE_METHODS,
  serviceChannel,
  type IpcResult,
  type WhylightEvents,
  type WhylightServices
} from '../../shared/api'
import type { CommandInput, CommandName } from '../../shared/commands'

type Handler = (...args: never[]) => unknown

/** Like the renderer's API, but main may answer synchronously. */
export type ServiceHandlers = {
  [S in keyof WhylightServices]: {
    [M in keyof WhylightServices[S]]: WhylightServices[S][M] extends (
      ...args: infer A
    ) => Promise<infer R>
      ? (...args: A) => R | Promise<R>
      : never
  }
}

export function registerIpc(
  services: ServiceHandlers,
  runCommand: (name: CommandName, input: CommandInput<CommandName>) => unknown
): void {
  handle(COMMAND_CHANNEL, runCommand)
  for (const [service, methods] of Object.entries(SERVICE_METHODS)) {
    const handlers = services[service as keyof ServiceHandlers] as Record<string, Handler>
    for (const method of Object.keys(methods)) {
      handle(serviceChannel(service, method), (...args) => handlers[method](...args))
    }
  }
}

function handle(channel: string, handler: Handler): void {
  ipcMain.handle(channel, async (_event, ...args): Promise<IpcResult<unknown>> => {
    try {
      return { ok: true, value: await handler(...(args as never[])) }
    } catch (error) {
      console.error(`${channel} failed`, error)
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  })
}

export function sendEvent<E extends keyof WhylightEvents>(
  target: WebContents,
  event: E,
  payload: WhylightEvents[E]
): void {
  if (!target.isDestroyed()) target.send(eventChannel(event), payload)
}
