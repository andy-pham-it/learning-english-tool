import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Auth } from '@angular/fire/auth';
import { UserProfileService, UserProfile } from './user-profile.service';

describe('UserProfileService', () => {
  let service: UserProfileService;
  let httpMock: HttpTestingController;

  const baseProfile: UserProfile = {
    uid: 'u1',
    displayName: null,
    photoURL: null,
    xp: 0,
    rank: 'Intern',
    flashcardsStudied: 0,
    gamesPlayed: 0,
    bossWins: 0,
    speakingSessions: 0,
    streak: 0,
    lastActiveDate: new Date(Date.now() - 86400000).toISOString().split('T')[0],
    lastSpeakDate: '',
  };

  beforeEach(() => {
    const auth = { currentUser: { uid: 'u1', displayName: null, photoURL: null, getIdToken: () => Promise.resolve('fake-token') } } as any;
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: auth },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(UserProfileService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  async function tick() { await new Promise((r) => setTimeout(r, 0)); }

  it('loads profile into subject', async () => {
    const p = service.loadOrCreateProfile();
    await tick();
    const req = httpMock.expectOne('/api/profile');
    req.flush({ ...baseProfile });
    await p;
    expect(service.getProfile()).toEqual({ ...baseProfile });
  });

  it('addXP increments xp locally', async () => {
    const p0 = service.loadOrCreateProfile();
    await tick();
    httpMock.expectOne('/api/profile').flush({ ...baseProfile });
    await p0;

    const p = service.addXP(100);
    await tick();
    httpMock.expectOne('/api/profile/xp').flush({ ok: true });
    await p;
    expect(service.getProfile()?.xp).toBe(100);
    expect(service.getProfile()?.rank).toBe('Junior Dev');
  });

  it('recordActivity calls activity endpoint and refreshes profile', async () => {
    const p0 = service.loadOrCreateProfile();
    await tick();
    httpMock.expectOne('/api/profile').flush({ ...baseProfile });
    await p0;

    const p = service.recordActivity('speaking');
    await tick();
    httpMock.expectOne('/api/profile/activity').flush({ ok: true });
    await tick();
    httpMock.expectOne('/api/profile').flush({ ...baseProfile, speakingSessions: 1, lastSpeakDate: new Date().toISOString().split('T')[0] });
    await p;
    expect(service.getProfile()?.speakingSessions).toBe(1);
  });
});