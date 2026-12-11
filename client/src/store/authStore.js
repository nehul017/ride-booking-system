import { create } from 'zustand';
import api, { setAccessToken } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';

export const useAuth = create((set) => ({
  user: null,
  profile: null,
  ready: false,
  async hydrate() {
    try {
      const { data } = await api.post('/auth/refresh');
      setAccessToken(data.data.accessToken);
      const me = await api.get('/auth/me');
      set({
        user: me.data.data.user,
        profile: me.data.data.driver || me.data.data.rider || me.data.data.admin || null,
        ready: true,
      });
      connectSocket();
    } catch {
      setAccessToken('');
      set({ user: null, profile: null, ready: true });
    }
  },
  setSession(payload) {
    setAccessToken(payload.accessToken);
    set({ user: payload.user, ready: true });
    connectSocket();
  },
  async refreshMe() {
    const me = await api.get('/auth/me');
    set({
      user: me.data.data.user,
      profile: me.data.data.driver || me.data.data.rider || me.data.data.admin || null,
    });
  },
  async logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // The local session still needs to end if the network call fails.
    }
    disconnectSocket();
    setAccessToken('');
    set({ user: null, profile: null });
  },
}));
