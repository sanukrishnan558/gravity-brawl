"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_GAME_CONFIG,
  DisplayNameSchema,
  type ActionInput,
  type CombatEvent,
  type MatchEndedEvent,
  type RoomSnapshot,
  type RoundEndedEvent
} from "@gravity-brawl/shared";
import { ProceduralSfx } from "../audio/ProceduralSfx";
import { CombatControls } from "../components/hud/CombatControls";
import { GameplayHud } from "../components/hud/GameplayHud";
import { SpectatorBanner } from "../components/hud/SpectatorBanner";
import { TouchControls } from "../components/hud/TouchControls";
import { WaitingRoom } from "../components/lobby/WaitingRoom";
import { MainMenu } from "../components/menu/MainMenu";
import { PrivateRoomPanel } from "../components/menu/PrivateRoomPanel";
import { SettingsModal } from "../components/menu/SettingsModal";
import { MatchOverlays } from "../components/results/MatchOverlays";
import { PhaserArena } from "../game/PhaserArena";
import {
  GravityBrawlGameClient,
  clearReconnectSession,
  loadReconnectSession,
  type GameClientCallbacks,
  type StoredReconnectSession
} from "../network/gameClient";
import {
  loadStoredDisplayName,
  requestCreatePrivateRoom,
  requestJoinPrivateRoom,
  requestPublicMatchmaking,
  saveStoredDisplayName
} from "../network/matchmakingApi";

const REDUCED_MOTION_KEY = "gravity_brawl_reduced_motion";

type ViewScreen = "menu" | "join_private" | "room";

export default function HomePage() {
  const [screen, setScreen] = useState<ViewScreen>("menu");
  const [displayName, setDisplayName] = useState("Pilot-1001");
  const [nameError, setNameError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [mySlotIndex, setMySlotIndex] = useState(-1);
  const [isSpectator, setIsSpectator] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [reconnectError, setReconnectError] = useState<string | null>(null);
  const [lastCombatEvent, setLastCombatEvent] = useState<CombatEvent | null>(null);
  const [lastRoundEnded, setLastRoundEnded] = useState<RoundEndedEvent | null>(null);
  const [lastMatchEnded, setLastMatchEnded] = useState<MatchEndedEvent | null>(null);
  const [hasVotedRematch, setHasVotedRematch] = useState(false);

  const [touchMove, setTouchMove] = useState({ x: 0, y: 0 });
  const [touchDashNonce, setTouchDashNonce] = useState(0);
  const [touchShoveNonce, setTouchShoveNonce] = useState(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const clientRef = useRef<GravityBrawlGameClient | null>(null);
  const sfxRef = useRef<ProceduralSfx | null>(null);
  const reconnectCancelledRef = useRef(false);

  const buildClientCallbacks = useCallback(
    (onUnexpectedDisconnect: () => void): GameClientCallbacks => ({
      onStateChange: (snap) => {
        setSnapshot(snap);
        if (snap.phase === "waiting" || snap.phase === "countdown") {
          setHasVotedRematch(false);
        }
      },
      onSessionAssigned: (evt) => {
        setMySlotIndex(evt.slotIndex);
        setIsSpectator(evt.isSpectator);
      },
      onCombatEvent: (evt) => {
        setLastCombatEvent(evt);
        if (evt.kind === "dash") sfxRef.current?.playDash();
        if (evt.kind === "shove_hit") sfxRef.current?.playShove();
      },
      onGravityWarning: () => sfxRef.current?.playGravityWarning(),
      onRoundEnded: (evt) => setLastRoundEnded(evt),
      onMatchEnded: (evt) => setLastMatchEnded(evt),
      onRoomError: (evt) => setStatusError(evt.message),
      onDisconnect: (code) => {
        clientRef.current = null;
        const saved = loadReconnectSession();
        if (code !== 1000 && saved && !reconnectCancelledRef.current) {
          onUnexpectedDisconnect();
          return;
        }
        clearReconnectSession();
        setSnapshot(null);
        setIsSpectator(false);
        setReconnecting(false);
        setScreen("menu");
      }
    }),
    []
  );

  const attemptReconnectSession = useCallback(
    async (saved: StoredReconnectSession) => {
      reconnectCancelledRef.current = false;
      setReconnecting(true);
      setReconnectError(null);

      for (let attempt = 0; attempt < 3; attempt++) {
        if (reconnectCancelledRef.current) {
          return;
        }
        try {
          const client = new GravityBrawlGameClient();
          clientRef.current = client;
          await client.reconnect(
            saved.roomId,
            saved.reconnectToken,
            saved.displayName,
            buildClientCallbacks(() => {
              const nextSaved = loadReconnectSession();
              if (nextSaved && !reconnectCancelledRef.current) {
                void attemptReconnectSession(nextSaved);
              }
            })
          );
          setReconnecting(false);
          setReconnectError(null);
          setScreen("room");
          return;
        } catch {
          clientRef.current = null;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 350));
          }
        }
      }

      clearReconnectSession();
      setReconnecting(false);
      setReconnectError("Unable to recover match session — returning to menu.");
    },
    [buildClientCallbacks]
  );

  useEffect(() => {
    setDisplayName(loadStoredDisplayName());
    const sfx = new ProceduralSfx();
    sfxRef.current = sfx;
    setMuted(sfx.isMuted());
    if (typeof window !== "undefined") {
      setReducedMotion(window.localStorage.getItem(REDUCED_MOTION_KEY) === "true");
    }

    const savedSession = loadReconnectSession();
    if (savedSession && !clientRef.current) {
      void attemptReconnectSession(savedSession);
    }
  }, [attemptReconnectSession]);

  const validateName = (): string | null => {
    const parsed = DisplayNameSchema.safeParse(displayName);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? "Enter 2–16 characters.");
      return null;
    }
    setNameError(null);
    return saveStoredDisplayName(parsed.data);
  };

  const attachAndEnterRoom = useCallback(
    async (
      reservation: Parameters<GravityBrawlGameClient["consumeSeatReservation"]>[0],
      cleanName: string
    ) => {
      sfxRef.current?.unlock();
      reconnectCancelledRef.current = false;
      const client = new GravityBrawlGameClient();
      clientRef.current = client;
      setHasVotedRematch(false);
      setLastCombatEvent(null);
      setLastRoundEnded(null);
      setLastMatchEnded(null);
      setReconnecting(false);
      setReconnectError(null);

      await client.consumeSeatReservation(
        reservation,
        cleanName,
        buildClientCallbacks(() => {
          const saved = loadReconnectSession();
          if (saved && !reconnectCancelledRef.current) {
            void attemptReconnectSession(saved);
          }
        })
      );
      setScreen("room");
    },
    [attemptReconnectSession, buildClientCallbacks]
  );

  const handleQuickPlay = async () => {
    setStatusError(null);
    const cleanName = validateName();
    if (!cleanName) return;
    setBusy(true);
    try {
      const res = await requestPublicMatchmaking(cleanName);
      if (!res.ok) {
        setStatusError(res.message);
        return;
      }
      await attachAndEnterRoom(res.reservation, cleanName);
    } catch {
      setStatusError("Unable to reach game server.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePrivate = async () => {
    setStatusError(null);
    const cleanName = validateName();
    if (!cleanName) return;
    setBusy(true);
    try {
      const res = await requestCreatePrivateRoom(cleanName);
      if (!res.ok) {
        setStatusError(res.message);
        return;
      }
      await attachAndEnterRoom(res.reservation, cleanName);
    } catch {
      setStatusError("Unable to create private room.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoinPrivate = async (code: string) => {
    setStatusError(null);
    const cleanName = validateName();
    if (!cleanName) {
      setScreen("menu");
      return;
    }
    setBusy(true);
    try {
      const res = await requestJoinPrivateRoom(code, cleanName);
      if (!res.ok) {
        setStatusError(res.message);
        return;
      }
      await attachAndEnterRoom(res.reservation, cleanName);
    } catch {
      setStatusError("Unable to join private room.");
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    reconnectCancelledRef.current = true;
    await clientRef.current?.leaveRoom();
    clientRef.current = null;
    clearReconnectSession();
    setSnapshot(null);
    setMySlotIndex(-1);
    setIsSpectator(false);
    setLastCombatEvent(null);
    setLastRoundEnded(null);
    setLastMatchEnded(null);
    setReconnecting(false);
    setReconnectError(null);
    setScreen("menu");
  };

  const handleInputSample = useCallback((inp: Omit<ActionInput, "seq">) => {
    clientRef.current?.sendInput(inp);
  }, []);

  const handleFpsSample = useCallback((fps: number) => {
    if (typeof window !== "undefined") {
      (window as unknown as { __GRAVITY_BRAWL_FPS?: number }).__GRAVITY_BRAWL_FPS = fps;
    }
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sfxRef.current?.setMuted(next);
  };

  const handleToggleReducedMotion = () => {
    const next = !reducedMotion;
    setReducedMotion(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(REDUCED_MOTION_KEY, next ? "true" : "false");
    }
  };

  const handleToggleRematch = () => {
    const next = !hasVotedRematch;
    setHasVotedRematch(next);
    clientRef.current?.sendRematchVote(next);
  };

  const inArena =
    screen === "room" &&
    snapshot !== null &&
    snapshot.phase !== "waiting" &&
    snapshot.phase !== "closed";

  const myCombatant = mySlotIndex >= 0 ? snapshot?.combatants[mySlotIndex] : undefined;
  const mySlotRoundWins = mySlotIndex >= 0 ? (snapshot?.slots[mySlotIndex]?.roundWins ?? 0) : 0;

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-b from-space-950 via-space-900 to-space-950">
      <SpectatorBanner
        isSpectator={Boolean(inArena && isSpectator)}
        reconnecting={reconnecting}
        reconnectError={reconnectError}
        slotRoundWins={mySlotRoundWins}
        matchTargetWins={snapshot?.matchTargetWins ?? DEFAULT_GAME_CONFIG.matchTargetWins}
        onCancelReconnect={() => void handleLeaveRoom()}
      />

      {screen === "menu" && (
        <MainMenu
          displayName={displayName}
          onDisplayNameChange={setDisplayName}
          nameError={nameError}
          busy={busy}
          statusError={statusError}
          onQuickPlay={() => void handleQuickPlay()}
          onCreatePrivate={() => void handleCreatePrivate()}
          onOpenJoinPrivate={() => {
            setStatusError(null);
            setScreen("join_private");
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {screen === "join_private" && (
        <PrivateRoomPanel
          busy={busy}
          error={statusError}
          onJoinByCode={(code) => void handleJoinPrivate(code)}
          onBack={() => {
            setStatusError(null);
            setScreen("menu");
          }}
        />
      )}

      {screen === "room" && snapshot && snapshot.phase === "waiting" && (
        <WaitingRoom
          snapshot={snapshot}
          mySlotIndex={mySlotIndex}
          onHostStartMatch={() => clientRef.current?.sendHostStartMatch()}
          onStartWithBots={() => clientRef.current?.sendStartWithBots()}
          onLeaveRoom={() => void handleLeaveRoom()}
        />
      )}

      {inArena && snapshot && (
        <div className="fixed inset-0 bg-space-950">
          <PhaserArena
            snapshot={snapshot}
            mySlotIndex={mySlotIndex}
            reducedMotion={reducedMotion}
            lastCombatEvent={lastCombatEvent}
            touchMove={touchMove}
            touchDashNonce={touchDashNonce}
            touchShoveNonce={touchShoveNonce}
            onInputSample={handleInputSample}
            onFpsSample={handleFpsSample}
          />
          <GameplayHud
            snapshot={snapshot}
            mySlotIndex={mySlotIndex}
            isSpectator={isSpectator}
            reducedMotion={reducedMotion}
            onOpenSettings={() => setSettingsOpen(true)}
            onLeaveRoom={() => void handleLeaveRoom()}
          />
          <TouchControls
            disabled={isSpectator || snapshot.phase !== "playing"}
            onMoveVector={setTouchMove}
          />
          {!isSpectator && (snapshot.phase === "playing" || snapshot.phase === "countdown") && (
            <CombatControls
              disabled={snapshot.phase !== "playing"}
              dashCooldownTicks={myCombatant?.dashCooldownTicks ?? 0}
              shoveCooldownTicks={myCombatant?.shoveCooldownTicks ?? 0}
              reducedMotion={reducedMotion}
              onDash={() => setTouchDashNonce((n) => n + 1)}
              onShove={() => setTouchShoveNonce((n) => n + 1)}
            />
          )}
          <MatchOverlays
            snapshot={snapshot}
            lastRoundEnded={lastRoundEnded}
            lastMatchEnded={lastMatchEnded}
            hasVotedRematch={hasVotedRematch}
            onToggleRematch={handleToggleRematch}
            onStartWithBots={() => clientRef.current?.sendStartWithBots()}
            onMainMenu={() => void handleLeaveRoom()}
          />
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        muted={muted}
        reducedMotion={reducedMotion}
        onToggleMute={handleToggleMute}
        onToggleReducedMotion={handleToggleReducedMotion}
        onClose={() => setSettingsOpen(false)}
      />
    </main>
  );
}
