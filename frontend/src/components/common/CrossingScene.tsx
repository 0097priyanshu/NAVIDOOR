import React, { memo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

// A single coordinate system keeps the hands, cane tips and crossing aligned at any size.
export const sceneAspectRatio = 340 / 256;

function Street() {
  return (
    <G>
      <Path fill="#CFEDE0" d="M3 167C-11 114 6 55 61 51C89 4 160 9 183 39C225 17 286 52 281 97C309 97 337 134 321 173Z" />
      <Circle cx="231" cy="91" r="45" fill="#FFF0CD" />
      <Path fill="#FFFEF5" d="M107 68q6-13 19-9c6-22 33-22 37 0q12-4 18 9Z M237 88q7-10 15-7c4-17 23-15 27-4q11-2 14 11Z" />
      <Path fill="#A5CFB3" d="M0 123q12-23 26-9 5-22 27-12l69 37q-6-29 22-28 17-17 37 7l33-7q13-23 34-8 15-14 27 3 22-8 26 12 17-3 21 16L0 164Z" />
      <Path fill="#67A684" d="M0 130q20-18 35-1 5-14 20-10l8 27-63 12Z M218 129q17-25 41-10 7-11 20-9 20 1 27 21Z" />
      <Path fill="#478862" d="M257 120q-5-27-20-25-1 13 20 25m4-5q-7-34 6-35 7 13-6 35m5-2q7-23 19-21 1 13-19 21M5 128Q-1 102 10 101q10 6-5 27" />
      <Path fill="#FFE4CD" d="M0 146Q190 126 304 125l21 22L0 181Z" />
      <Path fill="#DABBA9" d="M0 158l314-22 8 10-322 28Z" />
      <Path fill="#ACC3BE" d="M0 166l319-24c22 35 16 69-16 82-39 16-100 12-129 20C86 265 8 240 0 224Z" />
      <Path fill="#FFFEF7" d="M0 189l32-22 31-2-63 52Z M6 230l84-65 33-2-94 77Z M61 246l90-84 34-3-83 92Z M142 248l70-91 33-3-61 89Z M220 239l51-87 29-2-37 85Z M293 228l23-76 10 5 5 24-11 31Z" />
      <Path fill="#428561" d="M0 247v-43q13-2 24 33-4-32 9-41 15 6-3 38 26-23 36-10-2 12-28 17 19-1 22 9Z" />
      <Path fill="#86C998" d="M0 256v-26q15-8 25 23 1-23 14-24 8 8-6 23 23-11 42 4Z" />
      <Path fill="#FFD083" d="M13 211q-10-19 4-24 8 6-4 24m35 5q0-15 11-16 5 8-11 16" />
      {/* Pedestrian signal */}
      <Rect x="17" y="98" width="6" height="69" rx="3" fill="#668A81" />
      <Rect x="5" y="62" width="30" height="46" rx="9" fill="#203D39" />
      <Rect x="8" y="65" width="24" height="40" rx="7" fill="#32554B" />
      <Circle cx="22" cy="73" r="4.3" fill="#89FFAF" />
      <Path d="M12 85l6-5 4 1 3 5 4 1m-8-6-3 9-6 8m6-8 6 1 2 8" stroke="#89FFAF" strokeWidth="3.6" fill="none" />
    </G>
  );
}

function Boy() {
  return (
    <G>
      <Ellipse cx="94" cy="222" rx="59" ry="6" fill="#547F79" opacity={0.22} />
      {/* Sneakers and walking stride */}
      <Path fill="#32566B" d="M78 144l35 4-16 34-32 34-15-12 25-33Z" />
      <Path fill="#487996" d="M80 149l33-5 7 31 14 34-20 7-19-34Z" />
      <Path d="M60 198l12 10m40 1 18-6" stroke="#92B2BD" strokeWidth="4" />
      <Path fill="#256B56" d="M52 201l15 12 1 9q-3 8-10 3l-18-16q-3-4 3-7Z M114 213l18-7q16-1 17 10l-29 10q-5 1-6-13" />
      <Path fill="none" d="M41 207l20 18h5m51-3 30-9m-16-5 2 4m4-6 2 4m-81-2-4 4m9 0-4 4" stroke="white" strokeWidth="3" />
      {/* Backpack, shirt and sleeves */}
      <Path fill="#276752" d="M79 92Q56 87 54 119l-2 17q2 16 27 14l11-55Z" />
      <Path fill="#6DAD8F" d="M60 120q-10 1-9 19 4 8 15 7l3-24Z" />
      <Path fill="#FFBE8D" d="M109 111l12-7 12 19 10 4-2 12-17-6Z" />
      <Path fill="#A5E5C2" d="M79 91l22-3q14-1 25 20l-12 9 3 36q-22 7-47-2l4-35-12-4q2-16 17-21Z" />
      <Path fill="none" stroke="#55B38A" strokeWidth="2.5" d="M82 92q13 17 24 0m7 21 10-6" />
      <Path fill="#55B38A" d="M70 151l4-35 9 9-4 16q20 6 37 1l1 11q-22 7-47-2" />
      <Path fill="#327C62" d="M74 115q0-23 9-26l7 1q-10 11-9 28l-5 26-6-1Z" />
      <Path fill="#FFF8DA" d="M103 111l3 6 6 1-5 4 1 6-6-3-5 3 1-6-5-5 7-1Z" />
      <Path fill="#F7A675" d="M85 81v12q9 12 18 0l-1-13Z" />
      {/* Hair, smile and earpiece */}
      <Path fill="#633629" d="M71 76Q54 65 60 48q-7-14 10-17 1-15 19-12 12-13 29 1l11-1-4 8q14 8 1 23l-9 16Z" />
      <Path fill="#FFC498" d="M71 61Q62 58 63 67q2 9 11 8 6 15 26 15 30-1 26-34l-2-11q-14 3-27-8-5 12-19 13l-2 12Z" />
      <Path fill="#964F30" d="M68 45q-3-11 9-11 3-11 15-8 10-9 20 1-19-4-27 11-8-1-17 7" />
      <Path d="M86 53q4-4 10-2m15-1q5-2 9 1" stroke="#7C4632" strokeWidth="2.5" fill="none" />
      <Path d="M87 62q4-6 10-1m14-1q5-6 9-1" stroke="#482E28" strokeWidth="3" fill="none" />
      <Path d="M106 62l2 5-4 1" stroke="#D78061" strokeWidth="2" fill="none" />
      <Path fill="#FFA083" d="M81 69a6 3 0 1 0 12 0 6 3 0 1 0-12 0m33-2a5 3 0 1 0 10 0 5 3 0 1 0-10 0" />
      <Path fill="#863A33" d="M96 73q8 2 16-1-6 14-16 1" />
      <Path stroke="#FFF8E8" strokeWidth="2.5" d="M98 74q7 2 12-1" />
      <Circle cx="70" cy="66" r="5" fill="#FFFEF6" stroke="#6E7366" strokeWidth="1.6" />
      <Path stroke="white" strokeWidth="5" d="M70 66l2 9" />
      {/* Phone and outward audio pulses */}
      <Path fill="#FFBE8D" d="M65 109l10 6q-8 25-20 18-7-3-9-16l11-5 2 6Z" />
      <Circle cx="51" cy="99" r="22" fill="#59E992" opacity={0.18} />
      <G transform="rotate(-10 52 100)">
        <Rect x="39" y="77" width="27" height="45" rx="6" fill="#153E36" />
        <Rect x="42" y="81" width="21" height="36" rx="3" fill="#F0FFF5" />
        <Path stroke="#153E36" strokeWidth="3" d="M50 82h5" />
        <Circle cx="52.5" cy="99" r="10" fill="#AEF5B8" />
        <Path fill="#03704F" d="M44 98l17-7-6 17-3-7Z" />
        <Path stroke="#47B586" strokeWidth="2.5" d="M49 113h7" />
      </G>
      <Path fill="#FFC498" d="M58 120q-4 5-12 0-7-6-3-11 3-4 7 1l6 2q-1-7 4-7 3 1 2 8Z" />
      <Path fill="none" stroke="#339D73" strokeWidth="3.5" d="M50 69q1-8 8-10M42 69q1-14 12-18" />
    </G>
  );
}

function Girl() {
  return (
    <G>
      <Ellipse cx="193" cy="223" rx="52" ry="5" fill="#557979" opacity={0.25} />
      <Path fill="#538398" d="M169 150l36 3-14 35-23 20-13-12 16-21Z" />
      <Path fill="#7DACC0" d="M173 155l34-5 1 29 5 30-19 7-10-33Z" />
      <Path fill="none" stroke="#C2DFDF" strokeWidth="4" d="M161 191l11 11m21 7 16-6" />
      <Path fill="#E96968" d="M156 193l15 12q8 15-6 11l-20-16q2-9 11-7M194 213l18-7q15-1 15 12l-29 7Z" />
      <Path fill="none" stroke="#FFF7F0" strokeWidth="3" d="M146 198l20 16h5M198 222l27-7m-14-7 2 4m4-5 2 4M161 199l-3 4m8-1-4 5" />
      {/* Dark curls, rose headband and jacket */}
      <Path fill="#472C2A" d="M164 110q-24-6-12-25-9-14 1-29 6-23 30-22 19-8 34 11 16 10 9 32 10 11 2 20 3 15-16 14Z" />
      <Path fill="#F68A8B" d="M155 108q-3-18 23-14l26-1q19 1 15 18l-17 20Z" />
      <Path fill="#FFABA5" d="M173 100l25-2q16 0 25 21l10 12-13 11-12-12 4 27q-22 8-49-1l4-29-16 12-9-13 15-16Z" />
      <Path fill="#E76971" d="M166 128l2-10 2 20q13 17 41 6l1 13q-22 8-49-1Z" />
      <Path fill="#FFCEC5" d="M180 134h17q3 9 9 10l-2 6h-31l-2-6q8-1 9-10" />
      <Path fill="none" stroke="#FFF1DA" strokeWidth="3" d="M183 113l-1 13m13-14 2 11" />
      <Path fill="#BC694B" d="M177 91v12l12 12 12-13-1-11Z" />
      <Path fill="#FF9A97" d="M150 69q7-38 42-36 27 3 33 33l-5 1q-9-25-31-25-22-1-34 26Z" />
      <Path fill="#FFB5AD" d="M212 40q-9-19 3-16 6 2 4 12 10-9 15-2 3 9-16 9Z" />
      <Path fill="#D88B62" d="M157 67q17-3 25-17 12 17 29 19 11-6 10 5-1 8-10 8-3 17-25 17-31-1-29-32Z" />
      <Path fill="#744137" d="M185 43q14 0 25 15-14-4-25-15m-24 16q4-13 17-14Z" />
      <Path fill="none" stroke="#6B3831" strokeWidth="2.5" d="M162 67q5-4 9-2m15 0q5-2 10 1" />
      <Path fill="none" stroke="#442824" strokeWidth="3" d="M163 74q4-5 9 0m14 0q5-5 10 0" />
      <Path fill="none" stroke="#A85541" strokeWidth="2" d="M179 74l-2 5 4 1" />
      <Path fill="#EC826C" d="M161 80a5 3 0 1 0 10 0 5 3 0 1 0-10 0m30 0a6 3 0 1 0 12 0 6 3 0 1 0-12 0" />
      <Path fill="none" stroke="#70302E" strokeWidth="3" d="M174 85q7 8 15-1" />
      <Circle cx="214" cy="81" r="3" fill="#FFDE82" />
    </G>
  );
}

function GuideDog() {
  return (
    <G>
      <Ellipse cx="278" cy="224" rx="49" ry="5" fill="#557979" opacity={0.26} />
      <Path fill="none" stroke="#417A59" strokeWidth="5" d="M226 135l35 42m-31-40 62 32" />
      <Path fill="#DA8C3B" d="M256 185l21 8-11 19 5 6h-16l-1-13Zm34 2 12-2 8 21q10-1 10 7l-17 2-11-12Z" />
      <Path fill="#F5B653" d="M251 179q-23-2-27-23-1-8 5-4 13 16 34 16Z" />
      <Path fill="#FFC965" d="M285 167q-46-6-41 21l-13 23q-2 8 5 8h13q4-6-5-9l18-15q8 7 20 5l4 21q6 5 17 2 3-7-6-9l3-20q11-5 10-27l-7-13Z" />
      <Path fill="#FFE6A4" d="M257 184q20 9 35-6 4-11 15-11 2 17-9 24l-3 24q7 1 6 6h-11l-5-26q-14 4-28-11" />
      <Path fill="#7BBC78" d="M262 166l7-1 5 31-8 1Z" />
      <Path fill="#8BDC93" d="M281 165l7-6q3 18 22 19v8q-10 1-19-7l-21 7-2-7 18-5Z" stroke="#25694F" strokeWidth="2" />
      <Circle cx="269" cy="181" r="4.5" fill="#F6EDBD" stroke="#32644A" strokeWidth="2" />
      <Path fill="#FF8680" d="M311 162l12-4q6 14 0 16-8 2-12-12" />
      <Path fill="#FFC967" d="M286 155q-1-20 15-22 13-2 18 12l12 3q5 6-3 13-6 5-17 4l-9 7-15-8Z" />
      <Path fill="#FFE5AA" d="M305 154q3-9 18-6l7 4q-2 12-16 11Z" />
      <Path fill="#DE8A39" d="M296 136q-13-2-19 15-1 11 9 12 11-1 10-19" />
      <Circle cx="311" cy="145" r="3.2" fill="#422E2C" />
      <Path fill="#432E29" d="M325 148q4-6 10 0 0 5-6 7Z" />
      <Path fill="none" stroke="#7A4224" strokeWidth="2.6" d="M309 156q3 10 16 4" />
    </G>
  );
}

function Canes() {
  return (
    <G>
      <Path stroke="#324C4B" strokeWidth="7" d="M136 125l57 113M224 126l39 112" />
      <Path stroke="#FFFFFF" strokeWidth="4.3" d="M146 145l47 93M231 146l32 92" />
      <Path stroke="#EE5248" strokeWidth="5" d="M183 218l9 17M164 180l4 9M256 218l6 17m-18-55 3 9" />
      <Path stroke="#324C4B" strokeWidth="7" d="M193 238v1m70-1v1" />
      <Path fill="#FFC498" d="M130 125q9-5 14 4l3 6q-1 8-9 6-8-3-8-7Z" />
      <Path fill="#DA8E64" d="M144 126q-11 1-7 9l7 6q8 1 11-7l-6-10Zm78 8q-2 7 5 10 10 2 10-8l-6-8Z" />
      <Path fill="none" stroke="#995439" strokeWidth="2" d="M139 134l5-2m-2 6 5-3m80 4 5-3" />
    </G>
  );
}

export const CrossingScene = memo(function CrossingScene() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 340 256" strokeLinecap="round" strokeLinejoin="round">
      <Street />
      <Boy />
      <Girl />
      <GuideDog />
      <Canes />
      {/* Compass rose beside the heading */}
      <G transform="translate(302 45)">
        <Circle r="24" fill="#F9BC50" opacity={0.10} />
        <Circle r="18" fill="#FFF0D5" />
        <Circle r="14" fill="none" stroke="#EDAE54" strokeWidth="1.8" />
        <Path fill="#F6B741" d="M0-21l4 17 17 4-17 4-4 17-4-17-17-4 17-4Z" />
        <Path fill="#EB7972" d="M-4-4l17-9-9 17-17 9Z" />
        <Path fill="#CB5458" d="M-4-4l8 8-17 9Z" />
        <Circle r="3.5" fill="white" />
      </G>
      <Path fill="#EFA83E" d="M39 16q1 13 11 14-10 2-11 14-2-12-12-14 10-1 12-14m99 70q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8m108-74q1 7 8 8-7 2-8 9-1-7-8-9 7-1 8-8" />
      <Path fill="#F28A89" d="M249 69q1 7 8 8-7 1-8 9-1-8-8-9 7-1 8-8M16 37q0 6 6 7-6 1-6 7-1-6-6-7 5-1 6-7" />
      <G transform="translate(151 26) rotate(-22)">
        <Path fill="#EA7778" d="M0 4Q-17 1-13-8q7-4 13 9Q7-16 14-8 16 1 0 4" />
        <Path fill="#FFAE96" d="M0 3Q-13 0-8 9-5 13 0 6q7 7 9 1 1-7-9-4" />
        <Path fill="none" stroke="#854F43" strokeWidth="2" d="M0 6V0l-3-5m3 5 3-5" />
      </G>
      <Path fill="#EFA83E" d="M303 102q-13-1-10-8 4-3 10 6 4-13 9-10 6 4-6 12 6 5 2 7l-4-4q-9 8-9-1Z" />
    </Svg>
  );
});
