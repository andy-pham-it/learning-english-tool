import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Auth } from '@angular/fire/auth';
import { BehaviorSubject } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { buildAuthHeaders } from './firebase-token';

export interface UserProfile {
  uid: string;
  displayName: string | null;
  photoURL: string | null;
  xp: number;
  rank: string;
  flashcardsStudied: number;
  gamesPlayed: number;
  bossWins: number;
  speakingSessions: number;
  streak: number;
  lastActiveDate: string;
  lastSpeakDate: string;
}

const RANKS = [
  { name: 'Intern', minXP: 0 },
  { name: 'Junior Dev', minXP: 100 },
  { name: 'Mid-Level Dev', minXP: 300 },
  { name: 'Senior Dev', minXP: 700 },
  { name: 'Tech Lead', minXP: 1500 },
  { name: 'CTO', minXP: 3000 },
];

function getRankFromXP(xp: number): string {
  let rank = RANKS[0].name;
  for (const r of RANKS) if (xp >= r.minXP) rank = r.name;
  return rank;
}

@Injectable({ providedIn: 'root' })
export class UserProfileService {
  private http = inject(HttpClient);
  private auth = inject(Auth);

  private profileSubject = new BehaviorSubject<UserProfile | null>(null);
  public profile$ = this.profileSubject.asObservable();

  async loadOrCreateProfile(): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) return;
    const headers = await buildAuthHeaders(this.auth);
    const profile = await firstValueFrom(
      this.http.post<UserProfile>('/api/profile', { displayName: user.displayName, photoURL: user.photoURL }, { headers })
    );
    this.profileSubject.next(profile);
  }

  async addXP(amount: number): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) return;
    const headers = await buildAuthHeaders(this.auth);
    await firstValueFrom(this.http.post('/api/profile/xp', { amount }, { headers }));
    const current = this.profileSubject.value;
    if (current) {
      const newXP = current.xp + amount;
      const newRank = getRankFromXP(newXP);
      this.profileSubject.next({ ...current, xp: newXP, rank: newRank });
    }
  }

  async recordActivity(type: 'flashcard' | 'game' | 'boss' | 'speaking'): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) return;
    const headers = await buildAuthHeaders(this.auth);
    await firstValueFrom(this.http.post('/api/profile/activity', { type }, { headers }));
    await this.loadOrCreateProfile();
  }

  getProfile(): UserProfile | null {
    return this.profileSubject.value;
  }
}