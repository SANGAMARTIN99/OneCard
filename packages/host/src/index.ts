/**
 * OneCard host package: the authoritative room controller shared by the
 * online server, the Nearby host phone, and the in-app "vs bots" mode.
 */

export { Room, type RoomStatus } from './room';
export { RoomManager, type CreateRoomInput, type CreateRoomResult, type RoomManagerOptions } from './roomManager';
export { BOT_NAMES, BOT_PERSONALITIES, botAvatarId } from './botIdentity';
export {
  defaultHostDeps,
  systemClock,
  type GameSummary,
  type GameSummaryPlayer,
  type HostClock,
  type HostDeps,
  type HostTimer,
  type JoinResult,
  type RoomOptions,
  type RoomSink,
} from './types';
