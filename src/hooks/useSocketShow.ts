import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { SeatLock } from '../../shared/types';

function getOrCreateSessionId(): string {
  const key = 'cineverse_session_id';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = `sess-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

export function useSocketShow(showId: string | undefined, userId: string | undefined) {
  const sessionId = useMemo(() => getOrCreateSessionId(), []);
  const effectiveUserId = userId || sessionId;
  const socketRef = useRef<Socket | null>(null);

  const [connected, setConnected] = useState(false);
  const [bookedSeats, setBookedSeats] = useState<string[]>([]);
  const [lockedSeats, setLockedSeats] = useState<SeatLock[]>([]);
  const [lockError, setLockError] = useState<string | null>(null);

  useEffect(() => {
    if (!showId) return;

    const socket = io({
      transports: ['websocket', 'polling'],
      auth: {
        sessionId,
        userId: effectiveUserId,
      },
    });
    socketRef.current = socket;

    const handleSync = (payload: {
      showId: string;
      bookedSeats: string[];
      lockedSeats: SeatLock[];
    }) => {
      if (payload.showId !== showId) return;
      setBookedSeats(payload.bookedSeats || []);
      setLockedSeats(payload.lockedSeats || []);
    };

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join:show', showId);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('seats:sync', handleSync);
    socket.on('seats:updated', handleSync);

    return () => {
      socket.emit('leave:show', showId);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [showId, sessionId, effectiveUserId]);

  const myLockedSeats = useMemo(() => {
    const now = Date.now();
    return lockedSeats.filter(
      (l) =>
        l.expiresAt > now &&
        (l.sessionId === sessionId || (userId && l.userId === userId))
    );
  }, [lockedSeats, sessionId, userId]);

  const otherLockedSeats = useMemo(() => {
    const now = Date.now();
    return lockedSeats.filter(
      (l) =>
        l.expiresAt > now &&
        l.sessionId !== sessionId &&
        (!userId || l.userId !== userId)
    );
  }, [lockedSeats, sessionId, userId]);

  const earliestExpiry = useMemo(() => {
    if (myLockedSeats.length === 0) return null;
    return Math.min(...myLockedSeats.map((l) => l.expiresAt));
  }, [myLockedSeats]);

  const toggleSeatLock = useCallback(
    async (seatId: string): Promise<boolean> => {
      if (!showId) return false;
      setLockError(null);

      if (bookedSeats.includes(seatId)) {
        setLockError(`Seat ${seatId} is already booked.`);
        return false;
      }

      const isMine = myLockedSeats.some((l) => l.seatId === seatId);
      const isOther = otherLockedSeats.some((l) => l.seatId === seatId);

      if (isOther) {
        setLockError(`Seat ${seatId} is currently reserved by another guest.`);
        return false;
      }

      const event = isMine ? 'seat:unlock' : 'seat:lock';

      if (socketRef.current && socketRef.current.connected) {
        return new Promise<boolean>((resolve) => {
          socketRef.current!.emit(
            event,
            { showId, seatId },
            (ack: { ok: boolean; error?: string }) => {
              if (!ack?.ok && ack?.error) {
                setLockError(ack.error);
              }
              resolve(Boolean(ack?.ok));
            }
          );
        });
      }

      // REST fallback if socket is reconnecting
      const endpoint = isMine ? '/api/seats/unlock' : '/api/seats/lock';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          showId,
          seatId,
          userId: effectiveUserId,
          sessionId,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setLockError(json.error || 'Could not update seat lock.');
        return false;
      }
      return true;
    },
    [showId, bookedSeats, myLockedSeats, otherLockedSeats, effectiveUserId, sessionId]
  );

  return {
    connected,
    sessionId,
    bookedSeats,
    lockedSeats,
    myLockedSeats,
    otherLockedSeats,
    earliestExpiry,
    lockError,
    setLockError,
    toggleSeatLock,
    setInitialShowSeats: (booked: string[], locked: SeatLock[]) => {
      setBookedSeats(booked);
      setLockedSeats(locked);
    },
  };
}
