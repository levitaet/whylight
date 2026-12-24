import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import {
  COMMAND_CHANNEL,
  eventChannel,
  SERVICE_METHODS,
  serviceChannel,
  type IpcResult,
  type WhylightApi,
  type WhylightServices
} from '../shared/api'

async function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  const result = (await ipcRenderer.invoke(channel, ...args)) as IpcResult<unknown>
  if (!result.ok) throw new Error(result.message)
  return result.value
}

const services = Object.fromEntries(
  Object.entries(SERVICE_METHODS).map(([service, methods]) => [
    service,
    Object.fromEntries(
      Object.keys(methods).map((method) => [
        method,
        (...args: unknown[]) => invoke(serviceChannel(service, method), ...args)
      ])
    )
  ])
) as unknown as WhylightServices

const api: WhylightApi = {
  ...services,
  run: ((name, input) => invoke(COMMAND_CHANNEL, name, input)) as WhylightApi['run'],
  pathForFile: (file) => webUtils.getPathForFile(file),
  on(event, listener) {
    const channel = eventChannel(event)
    const forward = (_event: IpcRendererEvent, payload: unknown): void => listener(payload as never)
    ipcRenderer.on(channel, forward)
    return () => ipcRenderer.off(channel, forward)
  }
}

contextBridge.exposeInMainWorld('whylight', api)
