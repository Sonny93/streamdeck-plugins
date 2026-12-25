import { streamDeck } from '@elgato/streamdeck';
import { SingletonAction } from '@elgato/streamdeck';
import type { KeyDownEvent, WillAppearEvent } from '@elgato/streamdeck';

import type { SpotifyPlayerState } from '../spotify/spotify_player_state';
import { toggleSpotifyVideo } from '../spotify/toggle_spotify_video';
import type { PlayerStateHub } from './player_state_hub';
import { resolveVideoKeyState } from './resolve_video_key_state';
import { runSpotifyAction } from './run_spotify_action';

/** Key that switches the current track between audio and video; it is lit while the video plays, and greyed (and inert) when the track has none. */
export class ToggleVideoAction extends SingletonAction {
	override readonly manifestId = 'com.sonny93.spotify.toggle-video';

	private unsubscribe: (() => void) | undefined;

	constructor(private readonly playerStateHub: PlayerStateHub) {
		super();
	}

	override async onWillAppear(ev: WillAppearEvent): Promise<void> {
		this.unsubscribe ??= this.playerStateHub.subscribe((state) => {
			void this.refreshVisibleKeys(state);
		});
		await this.setKeyState(ev.action, this.playerStateHub.current);
	}

	override onWillDisappear(): void {
		if (this.actions.some(() => true)) {
			return;
		}
		this.unsubscribe?.();
		this.unsubscribe = undefined;
	}

	override async onKeyDown(ev: KeyDownEvent): Promise<void> {
		if (this.playerStateHub.current?.playingMedia === undefined) {
			return;
		}
		await runSpotifyAction(ev.action, toggleSpotifyVideo);
	}

	private async refreshVisibleKeys(
		state: SpotifyPlayerState | undefined
	): Promise<void> {
		try {
			await Promise.all(
				this.actions
					.toArray()
					.map((visibleAction) => this.setKeyState(visibleAction, state))
			);
		} catch (error) {
			streamDeck.logger.error('Cannot update the video key state', error);
		}
	}

	private async setKeyState(
		action: WillAppearEvent['action'],
		state: SpotifyPlayerState | undefined
	): Promise<void> {
		if (!action.isKey()) {
			return;
		}
		await action.setState(resolveVideoKeyState(state));
	}
}
