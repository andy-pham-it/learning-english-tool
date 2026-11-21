import { routes } from './app.routes';
import { authGuard } from './core/guards/auth.guard';
import { MainLayoutComponent } from './core/layout/main-layout/main-layout.component';

describe('app routes', () => {
  it('exposes /phrase-lab as an auth-guarded main-app route', () => {
    const layout = routes.find(r => r.component === MainLayoutComponent);
    expect(layout).toBeDefined();
    expect(layout?.canActivate).toContain(authGuard);
    const child = layout?.children?.find(r => r.path === 'phrase-lab');
    expect(child).toBeDefined();
    expect(child?.loadComponent).toBeDefined();
  });

  it('still exposes /sub-app/phrase-lab outside the layout', () => {
    expect(routes.some(r => r.path === 'sub-app/phrase-lab')).toBeTrue();
  });
});
