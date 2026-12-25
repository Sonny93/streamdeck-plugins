import { randomUUID } from 'node:crypto';

import { parseTransferOutcome } from './parse_transfer_outcome';
import { runPlatformScript } from './run_platform_script';
import type { SpotifyCommand } from './spotify_command';
import { SpotifyServices } from './spotify_services';
import { SpotifyTransferOutcome } from './spotify_transfer_outcome';

const MOVE_PLAYBACK = 'move-playback';

function buildBody(deviceId: string, interactionId: string): string {
	return `
		const deviceId = ${JSON.stringify(deviceId)};
		const connect = resolve(${JSON.stringify(SpotifyServices.connect)});
		const state = connect.getState();
		if (state?.activeDevice?.id === deviceId) {
			return { outcome: ${JSON.stringify(SpotifyTransferOutcome.alreadyActive)} };
		}
		const device = (state?.devices ?? []).find((candidate) => candidate.id === deviceId);
		if (!device) {
			return { outcome: ${JSON.stringify(SpotifyTransferOutcome.deviceNotFound)} };
		}
		const findLocalPull = () => {
			try {
				const service = resolve(${JSON.stringify(SpotifyServices.connectTransfer)});
				return typeof service?.pullToLocalDevice === 'function' ? service : undefined;
			} catch { return undefined; }
		};
		const localPull = device.isLocal === true ? findLocalPull() : undefined;
		const interaction = { interactionId: ${JSON.stringify(interactionId)} };
		if (localPull) {
			await localPull.pullToLocalDevice(interaction, ${JSON.stringify(MOVE_PLAYBACK)});
		} else {
			await connect.transferPlayback(deviceId, interaction);
		}
		return { outcome: ${JSON.stringify(SpotifyTransferOutcome.transferred)} };
	`;
}

/**
 * Builds the command that moves playback to a Spotify Connect device, the way Spotify's own device picker does; nothing happens when it already plays there.
 * This computer is reached by pulling playback to it (Spotify 1.3.12 and later), every other device, and this computer on an older Spotify, by a transfer.
 * Rejects with `SpotifyDeviceNotFoundError` when Spotify does not list the device.
 */
export function transferSpotifyPlayback(deviceId: string): SpotifyCommand {
	return async (session) => {
		parseTransferOutcome(
			await runPlatformScript(session, buildBody(deviceId, randomUUID())),
			deviceId
		);
	};
}
