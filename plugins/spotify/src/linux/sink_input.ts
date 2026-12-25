/** A playback stream of PipeWire/PulseAudio, reduced to what the volume dials use; `volume` is 0 to 1, `isAtFullVolume` tells whether every channel is at exactly 100 %. */
export type SinkInput = Readonly<{
	index: number;
	imageName: string;
	displayName: string;
	applicationName: string | undefined;
	volume: number;
	isAtFullVolume: boolean;
	isMuted: boolean;
	processId: number | undefined;
}>;
