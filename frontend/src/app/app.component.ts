import { Component, ElementRef, ViewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  title = 'Raju Dhaba';
  private transitionTimer: ReturnType<typeof setTimeout> | undefined;

  @ViewChild('routeStage') private routeStage?: ElementRef<HTMLElement>;

  onRouteActivate(): void {
    const stage = this.routeStage?.nativeElement;
    if (!stage) return;

    if (this.transitionTimer) clearTimeout(this.transitionTimer);
    stage.classList.remove('route-entering');
    void stage.offsetWidth;
    stage.classList.add('route-entering');

    this.transitionTimer = setTimeout(() => {
      stage.classList.remove('route-entering');
    }, 220);
  }
}
