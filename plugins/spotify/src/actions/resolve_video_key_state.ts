import type { SpotifyPlayerState } from '../spotify/spotify_player_state';
import { SpotifyPlayingMedia } from '../spotify/spotify_playing_media';
import { VideoKeyState } from './video_key_state';

/** Picks the image of a "Toggle video" key: lit while the video plays, plain while the audio does, greyed when the track has no video or Spotify is unreachable. */
export function resolveVideoKeyState(
	state: SpotifyPlayerState | undefined
): number {
	if (state?.playingMedia === undefined) {
		return VideoKeyState.unavailable;
	}
	return state.playingMedia === SpotifyPlayingMedia.video
		? VideoKeyState.video
		: VideoKeyState.audio;
}
