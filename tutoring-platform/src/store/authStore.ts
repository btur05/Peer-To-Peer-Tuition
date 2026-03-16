import { create } from 'zustand'
import { supabase } from '../lib/supabase'
import type { Profile, UserRole } from '../types/database'
import type { User, Session } from '@supabase/supabase-js'

interface AuthState {
  user: User | null
  session: Session | null
  profile: Profile | null
  loading: boolean
  setUser: (user: User | null) => void
  setSession: (session: Session | null) => void
  setProfile: (profile: Profile | null) => void
  setLoading: (loading: boolean) => void
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signUp: (email: string, password: string, fullName: string, role: UserRole, username?: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
  fetchProfile: (userId: string) => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  profile: null,
  loading: true,

  setUser: (user) => set({ user }),
  setSession: (session) => set({ session }),
  setProfile: (profile) => set({ profile }),
  setLoading: (loading) => set({ loading }),

  signIn: async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error }
    if (data.user) {
      await get().fetchProfile(data.user.id)
    }
    return { error: null }
  },

  signUp: async (email, password, fullName, role, username) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, role },
      },
    })
    if (error) return { error }
    if (data.user) {
      if (role === 'tutor') {
        await supabase.from('tutor_profiles').insert({
          user_id: data.user.id,
          bio: null,
          subjects: [],
          hourly_rate: 0,
          is_verified: false,
          is_active: true,
          pending_changes: null,
        })
      }

      // Write username and email to profile if provided
      if (username) {
        await supabase
          .from('profiles')
          .update({ username, email })
          .eq('id', data.user.id)
      } else {
        await supabase
          .from('profiles')
          .update({ email })
          .eq('id', data.user.id)
      }

      await get().fetchProfile(data.user.id)
    }
    return { error: null }
  },

  signOut: async () => {
    await supabase.auth.signOut()
    set({ user: null, session: null, profile: null })
  },

  fetchProfile: async (userId) => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()
    if (data) set({ profile: data })
  },
}))
