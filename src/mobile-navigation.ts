// Scoped to generated navigation with a separate mobile menu and action group.
export const mobileNavigation = `<style data-forma-navigation>
@media(max-width:540px){
  header .nav:has(> .menu-btn):has(> .nav-actions){
    gap:8px; padding:8px 12px; width:100%; flex-wrap:wrap;
    overflow-wrap:normal; align-items:center;
  }
  header .nav:has(> .menu-btn) > .logo{min-height:44px;font-size:1rem;gap:5px;margin-right:auto;white-space:nowrap}
  header .nav:has(> .menu-btn) > .logo i{width:26px;height:26px}
  header .nav > .menu-btn{padding:6px 9px;font-size:14px;white-space:nowrap;min-height:44px}
  header .nav:has(> .menu-btn) > .nav-actions .btn{padding:8px 10px;font-size:13px;min-height:44px;white-space:nowrap}
  header .nav:has(> .menu-btn) > .nav-links{top:100%}
}
</style>`;
