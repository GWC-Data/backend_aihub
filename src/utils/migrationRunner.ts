import { Migration } from '../models/Migration.js'

export interface MigrationStep {
  name: string
  run: () => Promise<void>
}

/** Runs each step exactly once, recording it in the `migrations` collection so later runs skip it. */
export async function runMigrations(steps: MigrationStep[]) {
  for (const step of steps) {
    const already = await Migration.findOne({ name: step.name })
    if (already) {
      console.log(`  = skip    ${step.name} (applied ${already.appliedAt.toISOString()})`)
      continue
    }
    await step.run()
    await Migration.create({ name: step.name })
    console.log(`  + applied ${step.name}`)
  }
}
