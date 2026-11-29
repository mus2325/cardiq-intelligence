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
    const comparisons = screen.getByRole('list', { name: 'Cards at zero spending' })
    const rows = Array.from(comparisons.querySelectorAll<HTMLElement>(':scope > li')).map(row => [
      within(row).getByRole('heading', { level: 4 }).textContent,
      within(row).getByText('Net per year').previousElementSibling?.textContent,
    ])
    expect(rows).toEqual([
      ['Copperline Cash', '$0.00'],
      ['Verdant Everyday', '$0.00'],
      ['Lumen Market', '-$49.00'],
      ['Waypoint Reserve', '-$95.00'],
    ])
    expect(screen.getByRole('status').textContent).toContain('Any card without an annual fee has $0.00 net value')
    expect(screen.getByRole('status').textContent).toContain('negative net value')

    await user.click(screen.getByRole('checkbox', { name: 'Only show cards with no annual fee' }))
    expect(comparisons.children).toHaveLength(2)
    expect(screen.getByRole('status').textContent).toContain('Only no-fee cards are shown.')
  })

  it('updates and announces results as spending changes, then moves focus on keyboard activation', async () => {
    const user = userEvent.setup()
    render(<App />)

    const travel = screen.getByRole('textbox', { name: 'Travel' })
    const status = screen.getByRole('status')
    await user.clear(travel)
    expect(status.textContent).toBe('Enter the missing spending amounts to compare. Use 0 for categories with no spending.')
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

it('blocks unknown and invalid fields separately and resumes on explicit zero', async () => {
  const user = userEvent.setup()
  render(<App />)
  const groceries = screen.getByRole('textbox', { name: 'Groceries' })
  await user.clear(groceries)
  expect(groceries.getAttribute('aria-invalid')).toBe('false')
  expect(screen.getByRole('heading', { name: 'Enter missing spending amounts' })).toBeTruthy()
  expect(screen.queryByText('TOP MATCH')).toBeNull()

  await user.type(groceries, '-1')
  expect(groceries.getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByRole('heading', { name: 'Check your spending amounts' })).toBeTruthy()
  expect(screen.queryByText('TOP MATCH')).toBeNull()

  await user.clear(groceries)
  await user.type(groceries, '0')
  expect(screen.queryByRole('heading', { name: 'Enter missing spending amounts' })).toBeNull()
  expect(screen.getByText('TOP MATCH')).toBeTruthy()
})

it('shows scenario leaders and the cap calculation, then updates stability after filtering', async () => {
  const user = userEvent.setup()
  render(<App />)
  const summary = screen.getByRole('region', { name: 'Leaders change across scenarios' })
  expect(within(summary).getByText('Waypoint Reserve · $732.82')).toBeTruthy()

  await user.click(screen.getAllByText('Why this card?')[0])
  expect(screen.getByText('$6,000.00 annual bonus spend cap · $1,800.00 above cap at 1% → $18.00')).toBeTruthy()
  await user.click(screen.getByRole('checkbox', { name: 'Only show cards with no annual fee' }))
  expect(screen.getByRole('heading', { name: 'Stable across these scenarios' })).toBeTruthy()
})

it('shows a base-case tie when displayed values match without designating a top match', async () => {
  const user = userEvent.setup()
  render(<App />)
  for (const input of screen.getAllByRole('textbox')) {
    await user.clear(input)
    await user.type(input, input.id === 'groceries' ? '0.01' : '0')
  }
  expect(screen.getByRole('heading', { name: 'Base-case tie' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('Base-case tie at $0.00')
  expect(screen.queryByText('TOP MATCH')).toBeNull()
})

it.each([
  { state: 'missing', target: 'Dining', activation: '{Enter}' },
  { state: 'invalid', target: 'Travel', activation: ' ' },
])('returns keyboard focus to the first $state amount', async ({ state, target, activation }) => {
  const user = userEvent.setup()
  render(<App />)

  await user.clear(screen.getByRole('textbox', { name: 'Dining' }))
  const spendingInput = screen.getByRole('textbox', { name: target })
  if (state === 'invalid') {
    await user.clear(spendingInput)
    await user.type(spendingInput, '-1')
  }

  const jump = screen.getByRole('button', { name: 'Jump to results' })
  jump.focus()
  await user.keyboard('{Enter}')
  await user.tab()
  await user.tab()
  const returnButton = screen.getByRole('button', { name: `Go to the first ${state} amount` })
  expect(document.activeElement).toBe(returnButton)
  await user.keyboard(activation)
  expect(document.activeElement).toBe(spendingInput)
})
