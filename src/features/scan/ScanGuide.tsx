import type { ReactNode } from 'react';
import { isTouch } from '../../lib/touch';
import { CardTour, type TourCard } from '../../ui/CardTour';
import { ScanIcon } from '../../ui/icons';
import { FaceDiagram } from './FaceDiagram';
import { useScanGuide } from './scanGuideStore';
import { useScanStore } from './scanStore';

const SCRAMBLED = 'RUBDFLUBR';

function Example({ good, label, children }: { good?: boolean; label: string; children: ReactNode }) {
  return (
    <div className={`guide-example ${good ? 'is-good' : 'is-bad'}`}>
      <div className="guide-frame">{children}</div>
      <span>
        {good ? '✓' : '✗'} {label}
      </span>
    </div>
  );
}

const face = <FaceDiagram stickers={SCRAMBLED} />;

function cards(phone: boolean): TourCard[] {
  return [
    {
      id: 'ready',
      tone: 'plain',
      art: <FaceDiagram stickers={SCRAMBLED} top="U" />,
      title: 'Get ready',
      body: (
        <ol>
          <li>Go somewhere bright. Turn on a light.</li>
          {phone ? (
            <>
              <li>Hold the phone upright in one hand.</li>
              <li>Hold the cube in front of its back camera with the other.</li>
            </>
          ) : (
            <>
              <li>Sit in front of your computer’s camera.</li>
              <li>Hold the cube up between you and the camera.</li>
            </>
          )}
          <li>
            If it asks to use the camera, tap <b>Allow</b>.
          </li>
        </ol>
      ),
    },
    {
      id: 'middle',
      tone: 'plain',
      art: (
        <div className="guide-middle">
          {face}
        </div>
      ),
      title: 'Only look at the middle square',
      body: (
        <p>
          Every side has one square in the middle. Its color is that side’s name. <b>Green in the middle = the green side</b>, even if the
          squares around it are all other colors.
        </p>
      ),
    },
    {
      id: 'top',
      tone: 'plain',
      art: <FaceDiagram stickers="    F    " top="U" />,
      title: 'Do the two things it tells you',
      body: (
        <>
          <p>For each side, the app gives you two colors:</p>
          <ol>
            <li>
              <b>Point at the camera:</b> the side with this middle square.
            </li>
            <li>
              <b>On top:</b> the side with this middle square faces the ceiling.
            </li>
          </ol>
        </>
      ),
      note: 'In the picture: green at the camera, yellow on top.',
    },
    {
      id: 'whole',
      tone: 'plain',
      art: (
        <div className="guide-examples">
          <Example good label="Turn the whole cube">
            {face}
          </Example>
          <Example label="Don’t twist it">
            <div className="guide-twisted">
              {face}
              {face}
            </div>
          </Example>
        </div>
      ),
      title: 'Don’t twist the cube!',
      body: (
        <p>
          To show another side, turn the <b>whole cube</b> in your hand, like a box. If you twist a row by accident, twist it back or start
          again.
        </p>
      ),
    },
    {
      id: 'fit',
      tone: 'plain',
      art: (
        <div className="guide-examples">
          <Example good label="Fills it">
            {face}
          </Example>
          <Example label="Too far">
            <div style={{ scale: '0.45' }}>{face}</div>
          </Example>
          <Example label="Tilted">
            <div style={{ rotate: '22deg' }}>{face}</div>
          </Example>
          <Example label="Finger">
            <div className="guide-finger">{face}</div>
          </Example>
        </div>
      ),
      title: 'Fill the square on the screen',
      body: (
        <p>
          Move the cube until <b>each of the 9 circles sits on its own sticker</b>. Keep it straight, and hold it by the edges so your
          fingers don’t cover any color.
        </p>
      ),
    },
    {
      id: 'still',
      tone: 'plain',
      art: (
        <div className="guide-examples">
          <Example good label="Got it!">
            {face}
          </Example>
        </div>
      ),
      title: 'Freeze until it says “Got it!”',
      body: (
        <p>
          Hold still for one second. It takes the picture by itself, then asks for the next side. <b>Do this 6 times</b> and you’re done.
        </p>
      ),
      note: 'Nothing happening? Line the cube up and tap the blue Capture button.',
    },
  ];
}

/** How to scan, one tiny step per card. Ends by starting the scan (or going back to it). */
export function ScanGuide() {
  const { open, step, goTo, close } = useScanGuide();
  const phase = useScanStore((s) => s.phase);
  const begin = useScanStore((s) => s.begin);
  if (!open) return null;
  return (
    <CardTour
      cards={cards(isTouch())}
      step={step}
      goTo={goTo}
      close={close}
      heading="How to scan your cube"
      finish={{
        label: phase === 'scan' ? 'Back to scanning' : 'Start scanning',
        icon: <ScanIcon />,
        onClick: () => {
          close();
          if (phase !== 'scan') begin();
        },
      }}
    />
  );
}
