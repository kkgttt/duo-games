import { JoinRoom, JoinRoomConfig, clearUserIdentity, createUserIdentity, exportUserIdentity, importUserIdentity, roles, scale } from "@trystero-p2p/core";
export type * from "@trystero-p2p/core/types";
export type MqttRoomConfig = JoinRoomConfig;
export declare const joinRoom: JoinRoom<MqttRoomConfig>;
export declare const getRelaySockets: () => Record<string, WebSocket>;
export declare const defaultRelayUrls: string[];
export { clearUserIdentity, createUserIdentity, exportUserIdentity, importUserIdentity, roles, scale };