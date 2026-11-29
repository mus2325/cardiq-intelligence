// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from './App'

afterEach(cleanup)

describe('rewards explorer', () => {
  it('shows tied no-fee cards and negative net values for fee cards at zero spending', async () => {
    const user = userEvent.setup()
    render(<App />)

    for (const input of screen.getAllByRole('textbox')) {
      await user.clear(input)
      await user.type(input, '0')
    }

    expect(screen.getByRole('heading', { name: 'Zero-spend comparison' })).toBeTruthy()
    expect(screen.queryByText('TOP MATCH')).toBeNull()
    const comparisons = within(screen.getByRole('list', { name: 'Cards at zero spending' }))
    const rows = comparisons.getAllByRole('listitem').map(row => [
      within(row).getByRole('heading').textContent,
      within(row).getByText('Net per year').previousElementSibling?.textContent,
    ])
    expect(rows).toEqual([
      ['Copperline Cash', '$0.00'],
      ['Verdant Everyday', '$0.00'],
      ['Lumen Market', '-$49.00'],
      ['Waypoint Reserve', '-$95.00'],
    ])
    expect(screen.getByRole('status').textContent).toContain('No-fee cards tie at $0.00')
    expect(screen.getByRole('status').textContent).toContain('negative net value')

    await user.click(screen.getByRole('checkbox', { name: 'Only show cards with no annual fee' }))
    expect(comparisons.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('status').textContent).toContain('Only no-fee cards are shown.')
  })

  it('updates and announces results as spending changes, then moves focus on keyboard activation', async () => {
    const user = userEvent.setup()
    render(<App />)

    const travel = screen.getByRole('textbox', { name: 'Travel' })
    const status = screen.getByRole('status')
    await user.clear(travel)
    expect(status.textContent).toBe('Complete the spending fields to compare.')
    await user.type(travel, '1000')
    expect(status.textContent).toContain('Waypoint Reserve leads with $1,065.40')
    expect(document.activeElement).toBe(travel)

    const jump = screen.getByRole('button', {
      name: 'Jump to results',
      description: 'Recommendations update as you edit.',
    })
    await user.tab()
    await user.tab()
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('checkbox'))
    await user.tab()
    expect(document.activeElement).toBe(jump)
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Ranked recommendations' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'View assumptions' }))
  })
})
