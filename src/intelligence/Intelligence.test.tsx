// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { App } from '../App'

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

it('navigates by keyboard and keeps real local interactions separate from simulation', async () => {
  const user = userEvent.setup()
  render(<App />)
  const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }))
  const inspector = nav.getByRole('link', { name: 'Interaction inspector' })
  inspector.focus()
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Interaction inspector' }))
  expect(screen.getByRole('status').textContent).toBe('No local interactions recorded.')

  await user.click(nav.getByRole('link', { name: 'Rewards explorer' }))
  await user.click(screen.getByRole('button', { name: 'Confirm demo decision' }))
  expect(screen.getByText('Demo decision recorded.')).toBeTruthy()
  await user.click(screen.getByRole('radio', { name: '4' }))
  await user.click(screen.getByRole('button', { name: 'Submit trust rating' }))
  expect(screen.getByText(/Trust rating recorded: 4 of 5/)).toBeTruthy()

  await user.click(inspector)
  const table = within(screen.getByRole('table', { name: 'Event log for this tab' }))
  expect(table.getAllByRole('row')).toHaveLength(3)
  expect(table.queryByText('Recommendations viewed')).toBeNull()
  expect(table.queryByText('Explorer started')).toBeNull()
  expect(table.getByText('4 / 5')).toBeTruthy()
  expect(table.queryByText('Explanation opened')).toBeNull()

  await user.click(nav.getByRole('link', { name: 'Product intelligence' }))
  expect(screen.getByRole('status').textContent).toBe('All variants · 560 synthetic sessions')
  expect(screen.queryByRole('table', { name: 'Event log for this tab' })).toBeNull()
  await user.click(inspector)
  await user.click(screen.getByRole('button', { name: 'Reset local interactions' }))
  expect(screen.getByRole('status').textContent).toBe('No local interactions recorded.')
  await user.click(nav.getByRole('link', { name: 'Rewards explorer' }))
  expect((screen.getByRole('button', { name: 'Confirm demo decision' }) as HTMLButtonElement).disabled).toBe(false)
})

it('records explicit explanation and scenario activation once and allows skipping without conversion', async () => {
  const user = userEvent.setup()
  render(<App />)
  const explanation = screen.getAllByText('Why this card?')[0]
  await user.click(explanation)
  await user.click(explanation)
  await user.click(explanation)
  await user.click(screen.getByText('Inspect scenario assumptions'))
  await user.click(screen.getByRole('button', { name: 'Skip optional actions' }))
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Optional demo decision' }))
  await user.click(screen.getByRole('link', { name: 'Interaction inspector' }))
  const table = within(screen.getByRole('table', { name: 'Event log for this tab' }))
  expect(table.getAllByRole('row')).toHaveLength(5)
  expect(table.getAllByText('Explanation opened')).toHaveLength(1)
  expect(table.getAllByText('Scenarios inspected')).toHaveLength(1)
  expect(table.queryByText('Demo decision confirmed')).toBeNull()
  expect(table.queryByText('Trust feedback submitted')).toBeNull()
})

it('filters variants and dates, reports unavailable metrics, and resets the synthetic cohort', async () => {
  window.history.replaceState(null, '', '/?view=intelligence')
  const user = userEvent.setup()
  render(<App />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Variant' }), 'A')
  expect(screen.getByRole('status').textContent).toBe('Variant A · 280 synthetic sessions')
  fireEvent.change(screen.getByLabelText('From (UTC)'), { target: { value: '2026-10-14' } })
  expect(screen.getByRole('status').textContent).toBe('Variant A · 20 synthetic sessions')
  const variantRegion = within(screen.getByRole('region', { name: 'Variant comparison' }))
  expect(variantRegion.getAllByText('20 simulated sessions · 20 started')).toHaveLength(2)
  fireEvent.change(screen.getByLabelText('Through (UTC)'), { target: { value: '2026-10-01' } })
  expect(screen.getByRole('status').textContent).toBe('Correct the dates to show results.')
  expect(variantRegion.queryByText(/NaN|Infinity/)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Reset filters' }))
  expect(screen.getByRole('status').textContent).toBe('All variants · 560 synthetic sessions')
})

it('keeps feedback independent of confirmation and records no result view for invalid inputs', async () => {
  const user = userEvent.setup()
  render(<App />)
  const dining = screen.getByRole('textbox', { name: 'Dining' })
  await user.clear(dining)
  await user.click(screen.getByRole('button', { name: 'Jump to results' }))
  const inspector = screen.getByRole('link', { name: 'Interaction inspector' })
  await user.click(inspector)
  expect(screen.getByRole('status').textContent).toBe('1 deduplicated events · demo session')
  expect(screen.queryByText('Recommendations viewed')).toBeNull()

  await user.click(screen.getByRole('link', { name: 'Rewards explorer' }))
  await user.type(dining, '0')
  await user.click(screen.getByRole('radio', { name: '5' }))
  await user.click(screen.getByRole('button', { name: 'Submit trust rating' }))
  await user.click(inspector)
  const table = within(screen.getByRole('table', { name: 'Event log for this tab' }))
  expect(table.queryByText('Recommendations viewed')).toBeNull()
  expect(table.getByText('5 / 5')).toBeTruthy()
  expect(table.queryByText('Demo decision confirmed')).toBeNull()
})
