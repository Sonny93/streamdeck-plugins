/** Raised when the current track cannot be switched between audio and video. */
export class SpotifyVideoUnavailableError extends Error {
	readonly code = 'E_SPOTIFY_VIDEO_UNAVAILABLE';
	override readonly name = 'SpotifyVideoUnavailableError';

	constructor() {
		super('Spotify cannot switch the current track between audio and video.');
	}
}
