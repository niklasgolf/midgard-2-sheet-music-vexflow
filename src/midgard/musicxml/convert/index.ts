/** MusicXML IR → Song conversion (Phase G3). */

export {
  ConversionError,
  convertMusicXmlScoreToSong,
  type ConversionDiagnostic,
  type ConvertToSongOptions,
  type ConvertToSongResult,
} from './toSong';
export {
  easyScoreDurationToken,
  easyScoreGraphicalDurationToken,
  spanTokenFromRational,
  timeSignatureToken,
} from './durationTokens';
export {
  accidentalFromAlter,
  clefFromMusicXml,
  easyScorePitch,
  keyFromFifths,
  pitchLabel,
} from './pitchTokens';
