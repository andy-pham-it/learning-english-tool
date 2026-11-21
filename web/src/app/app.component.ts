import { Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ExtensionTokenBridgeService } from './core/services/extension-token-bridge.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  title = 'web';
  private tokenBridge = inject(ExtensionTokenBridgeService);

  ngOnInit(): void {
    this.tokenBridge.start();
  }
}
