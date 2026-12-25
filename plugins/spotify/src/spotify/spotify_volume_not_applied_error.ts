/** Raised when Spotify did not confirm that its volume slider reached the requested level. */
export class SpotifyVolumeNotAppliedError extends Error {
	readonly code = 'E_SPOTIFY_VOLUME_NOT_APPLIED';
	override readonly name = 'SpotifyVolumeNotAppliedError';

	constructor(options: Readonly<{ volume: number }>) {
		super(`Spotify did not apply the volume ${options.volume}.`);
	}
}
