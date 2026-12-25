import { describe, expect, it } from 'vitest';

import type { SpotifyPlayerState } from '../spotify/spotify_player_state';
import { resolveVideoKeyState } from './resolve_video_key_state';
import { VideoKeyState } from './video_key_state';

function buildState(
	playingMedia: SpotifyPlayerState['playingMedia']
): SpotifyPlayerState {
	return {
		isPaused: false,
		trackUri: 'spotify:track:a',
		track: undefined,
		activeDeviceId: undefined,
		appVolume: undefined,
		playingMedia,
	};
}

describe('resolveVideoKeyState', () => {
	it('should light the key while the video plays', () => {
		expect(resolveVideoKeyState(buildState('video'))).toBe(VideoKeyState.video);
	});

	it('should show the plain key while the audio plays', () => {
		expect(resolveVideoKeyState(buildState('audio'))).toBe(VideoKeyState.audio);
	});

	it('should grey out a track that cannot be switched', () => {
		expect(resolveVideoKeyState(buildState(undefined))).toBe(
			VideoKeyState.unavailable
		);
	});

	it('should grey out the key while Spotify is unreachable', () => {
		expect(resolveVideoKeyState(undefined)).toBe(VideoKeyState.unavailable);
	});
});
