import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { AuthStore } from '../../core/stores/auth.store';
import { PvMainHeadingDirective } from '../../shared/directives/main-heading.directive';
import { DevkitChatPanelComponent } from './components/devkit-chat-panel.component';
import { DevkitThreadSidebarComponent } from './components/devkit-thread-sidebar.component';
import { DevkitAgentStore } from './services/devkit-agent.store';

@Component({
  selector: 'pv-devkit-agent-page',
  imports: [PvMainHeadingDirective, DevkitThreadSidebarComponent, DevkitChatPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './devkit-agent-page.component.html',
  styleUrl: './devkit-agent-page.component.scss',
})
export class DevkitAgentPageComponent {
  readonly store = inject(DevkitAgentStore);
  readonly auth = inject(AuthStore);

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.store.loadWorkspace();
      }
    });
  }
}
