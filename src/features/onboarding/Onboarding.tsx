import { isTouch } from '../../lib/touch';
import { CardTour, type TourCard } from '../../ui/CardTour';
import { BookIcon, CubeIcon, HandIcon, ScanIcon } from '../../ui/icons';
import { LESSONS } from '../learn/lessons';
import { useOnboarding } from './onboardingStore';

function cards(phone: boolean): TourCard[] {
  return [
    {
      id: 'play',
      art: <CubeIcon />,
      tone: 'blue',
      title: 'A cube you can play with',
      body: phone
        ? 'Drag a sticker to turn its layer, drag around the cube to look. Scramble it, then race the timer.'
        : 'Drag a sticker to turn its layer, drag around the cube to look, or use the keys. Scramble it, then race the timer.',
    },
    {
      id: 'learn',
      art: <BookIcon />,
      tone: 'yellow',
      title: 'Learn to solve it',
      body: `${LESSONS.length} short lessons take you through the beginner's method. Watch each step, then try it yourself on the same cube.`,
    },
    {
      id: 'scan',
      art: <ScanIcon />,
      tone: 'blue',
      title: 'Stuck on a real cube?',
      body: 'Open Scan and show its six faces to your camera. You get a 3D copy of your cube and the next move to make, all the way to solved.',
    },
    {
      id: 'hands',
      art: <HandIcon />,
      tone: 'green',
      title: 'Or turn it with your hands',
      body: 'Hold an imaginary cube in front of your camera and turn it with real finger tricks. The video never leaves your device.',
      note: phone ? 'On a phone, prop it up so both hands are free.' : undefined,
    },
  ];
}

/**
 * First-visit tour: what you can do here, in four cards, ending on hand control. Opens by
 * itself once; the help button in the top bar brings it back.
 */
export function Onboarding({ onTryHands }: { onTryHands: () => void }) {
  const { open, step, goTo, close } = useOnboarding();
  if (!open) return null;
  return (
    <CardTour
      cards={cards(isTouch())}
      step={step}
      goTo={goTo}
      close={close}
      heading={
        <>
          Welcome to <strong className="onboarding-brand">Cubя</strong>
        </>
      }
      finish={{
        label: 'Try hand control',
        icon: <HandIcon />,
        otherLabel: 'Just play',
        onClick: () => {
          close();
          onTryHands();
        },
      }}
    />
  );
}
