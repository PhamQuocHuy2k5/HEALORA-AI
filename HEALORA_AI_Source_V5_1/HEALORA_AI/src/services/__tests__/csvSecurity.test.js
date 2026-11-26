import { describe, expect, it } from 'vitest'
import { csvCell } from '../../components/admin/helpers.jsx'

describe('admin CSV export formula injection protection', () => {
  it.each(['=HYPERLINK("https://attacker.invalid")', '+SUM(1,1)', '-1+cmd', '@SUM(1,1)', '  =1+1', '\t=1+1', '\r=1+1'])('exports %j as text', input => {
    expect(csvCell(input)).toMatch(/^"'/)
  })
  it('preserves numeric values and quotes legitimate multiline text', () => {
    expect(csvCell(-12)).toBe('"-12"')
    expect(csvCell('Health, "information"\nwith context')).toBe('"Health, ""information""\nwith context"')
    expect(csvCell(null)).toBe('""')
  })
})
