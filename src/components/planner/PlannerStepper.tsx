import { Check } from 'lucide-react'

export type PlannerStep = 1 | 2 | 3 | 4

const STEPS: { step: PlannerStep; label: string }[] = [
  { step: 1, label: 'Prospekte' },
  { step: 2, label: 'Setup' },
  { step: 3, label: 'Plan' },
  { step: 4, label: 'Vergleich' },
]

interface PlannerStepperProps {
  currentStep: PlannerStep
  maxReachableStep: PlannerStep
  onSelectStep: (step: PlannerStep) => void
}

export function PlannerStepper({
  currentStep,
  maxReachableStep,
  onSelectStep,
}: PlannerStepperProps) {
  return (
    <div
      aria-label="Planungsschritte"
      className="grid grid-cols-4 gap-1.5 rounded-2xl border border-stone-200/90 bg-white p-1.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]"
    >
      {STEPS.map(({ step, label }) => {
        const isCurrent = step === currentStep
        const isCompleted = step < currentStep
        const isClickable = step <= maxReachableStep

        return (
          <button
            key={step}
            id={`planner-step-${step}`}
            type="button"
            disabled={!isClickable}
            onClick={() => isClickable && onSelectStep(step)}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center transition-all ${
              isCurrent
                ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                : isCompleted
                  ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : isClickable
                    ? 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
                    : 'cursor-not-allowed text-stone-400 opacity-60 dark:text-stone-600'
            }`}
          >
            <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full text-[11px] font-bold">
              {isCompleted ? <Check className="h-3.5 w-3.5" strokeWidth={2.75} /> : step}
            </span>
            <span className="text-[11px] font-semibold leading-none">{label}</span>
          </button>
        )
      })}
    </div>
  )
}
