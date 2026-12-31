import * as signalR from "@microsoft/signalr";
import { API_URL } from "./api";

import type { Interaction } from "../types/models";

export type HubState = "connecting" | "connected" | "disconnected";
let connection: signalR.HubConnection | null = null;

export interface PenaltyWireEvent {
  senderId: string;
  payload: Record<string, unknown>;
}

type PenaltyListener = (event: PenaltyWireEvent) => void;
const penaltyListeners = new Set<PenaltyListener>();
export type HomeRestPose = 'idle' | 'sit' | 'sleep';
export interface HomePresence { pose?: HomeRestPose; y?: number; x: number; z: number; rotation: number; moving: boolean }
export interface HomeCell { x: number; y: number; z: number }
export interface SignDesign { text: string; color: string; font: "rounded" | "serif" | "mono" }
export interface HomeBuildItem extends HomeCell { kind: string; rotation: number; sign?: SignDesign | null }
export interface HomeCellChange extends HomeCell { item: HomeBuildItem | null }
const homeListeners = new Set<(change?: HomeCellChange) => void>();
const presenceListeners = new Set<(presence: HomePresence) => void>();

export function subscribeHomeGame(changed: (change?: HomeCellChange) => void, presence: (value: HomePresence) => void): () => void {
  homeListeners.add(changed);
  presenceListeners.add(presence);
  return () => { homeListeners.delete(changed); presenceListeners.delete(presence); };
}

export async function sendHomePresence(value: HomePresence): Promise<void> {
  if (!isLoveHubConnected()) return;
  try { await connection!.invoke("SendHomeGameAvatar", value.x, value.y ?? 0, value.z, value.rotation, value.moving, value.pose ?? "idle"); }
  catch (error) { console.warn("Không thể đồng bộ vị trí", error); }
}

export function subscribePenaltyEvents(listener: PenaltyListener): () => void {
  penaltyListeners.add(listener);
  return () => {
    penaltyListeners.delete(listener);
  };
}

export function isLoveHubConnected(): boolean {
  return connection?.state === signalR.HubConnectionState.Connected;
}

export async function sendPenaltyEvent(payload: Record<string, unknown>): Promise<boolean> {
  if (!connection || connection.state !== signalR.HubConnectionState.Connected) {
    return false;
  }
  try {
    await connection.invoke("SendPenaltyEvent", payload);
    return true;
  } catch (error) {
    console.warn("Không thể gửi sự kiện Penalty qua SignalR:", error);
    return false;
  }
}

export async function startLoveHub(
  token: string,
  onInteraction: (interaction: Interaction) => void,
  onStateChange: (state: HubState) => void = () => {},
) {
  /*
   * Nếu có connection cũ thì dừng trước.
   */
  if (connection) {
    await stopLoveHub();
  }

  connection = new signalR.HubConnectionBuilder()
    .withUrl(`${API_URL}/hubs/love`, {
      accessTokenFactory: () => token,
    })

    /*
     * Mất kết nối sẽ thử lại:
     *
     * ngay lập tức
     * sau 2 giây
     * sau 5 giây
     * sau 10 giây
     */
    .withAutomaticReconnect([0, 2000, 5000, 10000])

    .configureLogging(signalR.LogLevel.Warning)

    .build();

  /*
   * Event backend đang gửi.
   *
   * Tên này phải khớp chính xác với:
   *
   * SendAsync(
   *   "InteractionReceived",
   *   dto
   * )
   */
  connection.on("InteractionReceived", onInteraction);

  connection.on("PenaltyEvent", (event: PenaltyWireEvent) => {
    penaltyListeners.forEach((listener) => listener(event));
  });
  connection.on("HomeGameChanged", (change?: HomeCellChange) => homeListeners.forEach(listener => listener(change)));
  connection.on("HomeGamePresence", (value: HomePresence) => presenceListeners.forEach(listener => listener(value)));
  connection.onreconnected(() => homeListeners.forEach(listener => listener()));

  /*
   * SignalR bắt đầu reconnect.
   */
  connection.onreconnecting(() => {
    onStateChange("connecting");
  });

  /*
   * Khi reconnect thành công,
   * AppLayout sẽ gọi /unread
   * để lấy những interaction
   * xảy ra trong thời gian websocket mất.
   */
  connection.onreconnected(() => {
    onStateChange("connected");
  });

  connection.onclose(() => {
    onStateChange("disconnected");
  });

  onStateChange("connecting");

  await connection.start();

  onStateChange("connected");
  homeListeners.forEach(listener => listener());
}

export async function stopLoveHub() {
  if (!connection) {
    return;
  }

  const currentConnection = connection;

  connection = null;

  try {
    await currentConnection.stop();
  } catch (error) {
    console.warn("Không thể stop SignalR:", error);
  }
}
