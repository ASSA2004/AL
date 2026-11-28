import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createInitialDatabase } from '@/data/seedData';
import { getActiveActor, hasRole } from '@/services/authService';
import * as svc from '@/services/schoolService';
import { SchoolDatabase, UserAccount } from '@/types/domain';

const STORAGE_KEY = 'al_matriculation_db_v3';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface SchoolContextValue {
  db: SchoolDatabase;
  actor: UserAccount;
  /** For Coordinator+Teacher users: switches between 'coordinator' and 'teacher' active view */
  coordinatorSubView: 'coordinator' | 'teacher';
  setCoordinatorSubView: (view: 'coordinator' | 'teacher') => void;
  switchDemoUser: (userId: string) => void;
  resetDemoDatabase: () => void;
  toasts: ToastMessage[];
  notify: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  mutate: <T>(fn: (draft: SchoolDatabase, actorId: string) => T, successMsg?: string) => T | undefined;
  markNotificationRead: (notificationId: string) => void;
  sendDirectMessage: (recipientId: string, text: string, studentId?: string) => void;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);

function loadInitialDb(): SchoolDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SchoolDatabase;
      if (parsed && parsed.config && Array.isArray(parsed.users) && Array.isArray(parsed.students)) {
        return {
          ...createInitialDatabase(),
          ...parsed,
          dailyTopics: Array.isArray(parsed.dailyTopics)
            ? parsed.dailyTopics
            : createInitialDatabase().dailyTopics,
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }
  return createInitialDatabase();
}

export const SchoolProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<SchoolDatabase>(loadInitialDb);
  const [actorId, setActorId] = useState<string>('parent-sarah');
  const [coordinatorSubView, setCoordinatorSubView] = useState<'coordinator' | 'teacher'>('coordinator');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore quota errors in constrained environments
    }
  }, [db]);

  // Periodically process 30-min automatic approvals
  useEffect(() => {
    const timer = setInterval(() => {
      setDb((prev) => {
        const clone = structuredClone(prev);
        const changed = svc.processAutoApprovals(clone);
        return changed > 0 ? clone : prev;
      });
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, type: ToastMessage['type'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
      setTimeout(() => dismissToast(id), 3200);
    },
    [dismissToast]
  );

  const actor = useMemo(() => {
    try {
      return getActiveActor(db, actorId);
    } catch {
      return db.users[0];
    }
  }, [db, actorId]);

  const switchDemoUser = useCallback(
    (userId: string) => {
      const target = db.users.find((u) => u.id === userId && u.status === 'active');
      if (!target) {
        notify('Selected user account is unavailable or archived.', 'error');
        return;
      }
      setActorId(userId);
      if (hasRole(target, 'coordinator')) {
        setCoordinatorSubView('coordinator');
      }
      notify(`Switched to ${target.name} (${target.designation})`, 'info');
    },
    [db.users, notify]
  );

  const resetDemoDatabase = useCallback(() => {
    const fresh = createInitialDatabase();
    setDb(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    notify('Demo school data reset to initial state.', 'info');
  }, [notify]);

  const mutate = useCallback(
    <T,>(fn: (draft: SchoolDatabase, activeActorId: string) => T, successMsg?: string): T | undefined => {
      try {
        const clone = structuredClone(db);
        const result = fn(clone, actor.id);
        setDb(clone);
        if (successMsg) notify(successMsg, 'success');
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Action could not be completed.';
        notify(message, 'error');
        return undefined;
      }
    },
    [db, actor.id, notify]
  );

  const markNotificationRead = useCallback((notificationId: string) => {
    setDb((prev) => {
      const clone = structuredClone(prev);
      const n = clone.notifications.find((item) => item.id === notificationId);
      if (n) n.read = true;
      return clone;
    });
  }, []);

  const sendDirectMessage = useCallback(
    (recipientId: string, text: string, studentId?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      mutate((draft, activeId) => {
        const sender = getActiveActor(draft, activeId);
        const recipient = draft.users.find((u) => u.id === recipientId);
        if (!recipient) throw new Error('Recipient not found.');
        const threadKey = [sender.id, recipient.id].sort().join('-') + (studentId ? `-${studentId}` : '');
        draft.directMessages.push({
          id: `dm-${Date.now()}`,
          schoolId: sender.schoolId,
          threadId: threadKey,
          senderId: sender.id,
          senderName: sender.name,
          senderRole: sender.designation,
          recipientId: recipient.id,
          recipientName: recipient.name,
          studentId,
          text: trimmed,
          createdAt: new Date().toISOString(),
          read: false,
        });
      }, 'Message sent');
    },
    [mutate]
  );

  return (
    <SchoolContext.Provider
      value={{
        db,
        actor,
        coordinatorSubView,
        setCoordinatorSubView,
        switchDemoUser,
        resetDemoDatabase,
        toasts,
        notify,
        dismissToast,
        mutate,
        markNotificationRead,
        sendDirectMessage,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
};

export function useSchool(): SchoolContextValue {
  const ctx = useContext(SchoolContext);
  if (!ctx) throw new Error('useSchool must be used inside SchoolProvider');
  return ctx;
}
