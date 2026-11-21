import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { MainLayoutComponent } from './main-layout.component';
import { AuthService } from '../../auth/auth.service';
import { UserProfileService, UserProfile } from '../../services/user-profile.service';

describe('MainLayoutComponent', () => {
  let fixture: ComponentFixture<MainLayoutComponent>;

  beforeEach(async () => {
    const profileService = jasmine.createSpyObj('UserProfileService', ['loadOrCreateProfile']);
    Object.defineProperty(profileService, 'profile$', {
      get: () => new BehaviorSubject<UserProfile | null>(null).asObservable(),
    });

    await TestBed.configureTestingModule({
      imports: [MainLayoutComponent, RouterTestingModule],
      providers: [
        { provide: AuthService, useValue: { logout: jasmine.createSpy('logout') } },
        { provide: UserProfileService, useValue: profileService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
  });

  it('leaves room below page content for the fixed bottom nav', () => {
    const main: HTMLElement = fixture.nativeElement.querySelector('main');
    expect(main.classList.contains('pb-32')).toBeTrue();
  });
});
