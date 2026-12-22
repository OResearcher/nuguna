import React from 'react';
import {AbsoluteFill, Composition, OffthreadVideo, Series, registerRoot, staticFile, useCurrentFrame} from 'remotion';

function Clip({clip}) {
  const seconds = useCurrentFrame() / 30;
  const section = clip.sections.findLast(s => s.at <= seconds);
  const cue = clip.cues.findLast(c => c.at <= seconds);
  return <AbsoluteFill style={{background: '#0c1113', color: '#f6fafc', fontFamily: 'Malgun Gothic, sans-serif', textAlign: 'center'}}>
    <div style={{lineHeight: '76px', fontSize: 29, color: '#a6daf4'}}>{section?.name || clip.title}</div>
    <OffthreadVideo muted src={staticFile(clip.file)} style={{height: 520, width: '100%', objectFit: 'contain'}} />
    <div style={{fontSize: 30, lineHeight: 1.45, margin: '14px 48px'}}>{cue?.text}</div>
  </AbsoluteFill>;
}

const Movie = ({clips}) => <Series>{clips.map(clip =>
  <Series.Sequence key={clip.file} durationInFrames={clip.frames}><Clip clip={clip}/></Series.Sequence>
)}</Series>;

registerRoot(() => <Composition id="Study" component={Movie} width={1280} height={720} fps={30}
  calculateMetadata={({props}) => ({durationInFrames: props.clips.reduce((sum, c) => sum + c.frames, 0)})}/>);
