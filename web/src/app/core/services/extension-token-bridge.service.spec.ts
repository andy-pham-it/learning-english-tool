import { TestBed } from '@angular/core/testing';
import { Auth } from '@angular/fire/auth';
import { ExtensionTokenBridgeService } from './extension-token-bridge.service';

describe('ExtensionTokenBridgeService', () => {
  const authStub: { currentUser: { getIdToken: () => Promise<string> } | null } = {
    currentUser: { getIdToken: () => Promise.resolve('fresh-token') },
  };
  let service: ExtensionTokenBridgeService;
  let postSpy: jasmine.Spy;

  beforeEach(() => {
    authStub.currentUser = { getIdToken: () => Promise.resolve('fresh-token') };
    TestBed.configureTestingModule({
      providers: [ExtensionTokenBridgeService, { provide: Auth, useValue: authStub }],
    });
    service = TestBed.inject(ExtensionTokenBridgeService);
    postSpy = spyOn(window, 'postMessage').and.callThrough();
    service.start();
  });

  it('replies with the ID token to a bridge request', async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: { type: 'proenglish:requestToken', requestId: 'r1' },
      origin: window.location.origin,
      source: window,
    }));
    await TestBed.inject(Auth).currentUser!.getIdToken();
    await Promise.resolve();
    expect(postSpy).toHaveBeenCalledWith(
      { type: 'proenglish:token', requestId: 'r1', token: 'fresh-token' },
      window.location.origin
    );
  });

  it('replies with null when signed out', async () => {
    authStub.currentUser = null;
    window.dispatchEvent(new MessageEvent('message', {
      data: { type: 'proenglish:requestToken', requestId: 'r2' },
      origin: window.location.origin,
      source: window,
    }));
    await Promise.resolve();
    await Promise.resolve();
    expect(postSpy).toHaveBeenCalledWith(
      { type: 'proenglish:token', requestId: 'r2', token: null },
      window.location.origin
    );
  });

  it('ignores messages from other origins', async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: { type: 'proenglish:requestToken', requestId: 'r3' },
      origin: 'https://evil.example',
      source: window,
    }));
    await Promise.resolve();
    expect(postSpy).not.toHaveBeenCalled();
  });
});
