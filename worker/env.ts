import type { Floor } from './lobby.ts'
import type { Room } from './room.ts'

export interface Env {
  ASSETS: Fetcher
  ROOM: DurableObjectNamespace<Room>
  FLOOR: DurableObjectNamespace<Floor>
}
