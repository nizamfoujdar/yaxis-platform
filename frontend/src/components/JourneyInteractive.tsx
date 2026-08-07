import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const JOURNEY = [
  { step: 'Discover', desc: 'Goal-matched, RERA-verified shortlists tailored to your currency and goals.' },
  { step: 'Verify', desc: 'We visit on your behalf. You watch live. Everything documented.' },
  { step: 'Acquire', desc: 'Remote KYC, Power-of-Attorney & banking-channel compliance managed end-to-end.' },
  { step: 'Manage', desc: 'Tenancy, rent collection & upkeep handled from any time zone.' },
  { step: 'Exit', desc: "Resale, capital-gains planning & repatriation support when you're ready." },
];

export default function JourneyInteractive() {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>('.journey-card');

      // Header visible on entry — only cards animate in
      gsap.set('.journey-header', { opacity: 1, y: 0 });
      gsap.set(cards, { y: 32, opacity: 0 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: pinRef.current,
          start: 'top top',
          end: '+=160%',
          scrub: 0.55,
          pin: true,
          anticipatePin: 1,
          pinSpacing: true,
          invalidateOnRefresh: true,
        },
      });

      cards.forEach((card, i) => {
        tl.to(
          card,
          { y: 0, opacity: 1, ease: 'power2.out', duration: 0.45 },
          i * 0.28
        );
      });

      tl.to({}, { duration: 0.45 });
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="journey"
      className="relative"
      style={{ background: 'var(--ink)' }}
    >
      <div ref={pinRef} className="relative min-h-screen flex flex-col justify-center py-16 md:py-0">
        <div className="relative z-10 max-w-7xl mx-auto px-6 w-full">
          <div className="journey-header mb-10 md:mb-12">
            <p
              className="text-[11px] tracking-[0.35em] uppercase mb-4"
              style={{ color: 'rgba(245,240,230,0.45)' }}
            >
              The NRI ownership journey
            </p>
            <h2 className="font-display font-light text-4xl md:text-5xl text-[var(--cream)] leading-tight">
              From shortlist to sale proceeds —<br />
              <em className="font-medium">we stay accountable.</em>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-0">
            {JOURNEY.map((j, i) => (
              <div
                key={j.step}
                className="journey-card relative p-6 md:p-8 flex flex-col group"
                style={{
                  background: 'var(--ink)',
                  borderTop: '1px solid rgba(245,240,230,0.1)',
                  borderBottom: '1px solid rgba(245,240,230,0.1)',
                  borderRight:
                    i < JOURNEY.length - 1 ? '1px solid rgba(245,240,230,0.1)' : 'none',
                }}
              >
                <div
                  className="font-display leading-none mb-4 select-none pt-1"
                  style={{ fontSize: '48px', color: 'rgba(245,240,230,0.08)' }}
                >
                  {String(i + 1).padStart(2, '0')}
                </div>

                <div className="font-display text-xl md:text-2xl text-[var(--cream)] mb-3 leading-snug">
                  {j.step}
                </div>

                <p
                  className="text-[13px] leading-relaxed flex-1"
                  style={{ color: 'rgba(245,240,230,0.55)' }}
                >
                  {j.desc}
                </p>

                <div
                  className="mt-6 h-px w-0 group-hover:w-full transition-all duration-700"
                  style={{ background: 'var(--gold)' }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
