import { connectToRunningSpotify } from './connect_to_running_spotify';
import { setSpotifyVolume } from './set_spotify_volume';
import { useSpotifySession } from './use_spotify_session';

/** Moves the volume slider of an already running Spotify; never launches it, and rejects when its DevTools port is closed. */
export async function setRunningSpotifyVolume(volume: number): Promise<void> {
	await useSpotifySession(
		await connectToRunningSpotify(),
		setSpotifyVolume(volume)
	);
}
