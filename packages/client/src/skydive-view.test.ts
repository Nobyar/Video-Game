import { describe, expect, it } from 'vitest';
import { SKYDIVE_COURSES } from '@game/shared';
import { RING_COUNT, inviteCourse, nearestCourse, ringRoles } from './skydive-view';

const idle = { phase: 'idle' as const, course: 0, gate: 0 };

describe('skydive rings', () => {
  it('has a role for every gate and pad of every course', () => {
    expect(RING_COUNT).toBe(SKYDIVE_COURSES.reduce((n, c) => n + c.gates.length + 1, 0));
    expect(ringRoles(idle, 0)).toHaveLength(RING_COUNT);
  });

  it('shows nothing away from a course, and only the first ring of the course you are near', () => {
    expect(ringRoles(idle, 0).every((r) => r === 'hidden')).toBe(true);
    const roles = ringRoles(idle, 2);
    expect(roles.filter((r) => r !== 'hidden')).toEqual(['start']);
    // It is course 2's first gate: after course 1's gates and pad.
    expect(roles[SKYDIVE_COURSES[0]!.gates.length + 1]).toBe('start');
  });

  it('shows only the next ring bright, the one after dim, then the pad, on the course you are flying', () => {
    const c = SKYDIVE_COURSES[0]!;
    const at = (gate: number) => ringRoles({ phase: 'running', course: c.id, gate }, c.id);
    expect(at(1).slice(0, c.gates.length + 1)).toEqual(['hidden', 'next', 'after', 'hidden']);
    expect(at(c.gates.length).slice(0, c.gates.length + 1)).toEqual(['hidden', 'hidden', 'hidden', 'pad']);
    // The other courses stay dark while you run one.
    expect(at(1).slice(c.gates.length + 1).every((r) => r === 'hidden')).toBe(true);
  });

  it('finds the nearest course whose first ring is in range', () => {
    const g = SKYDIVE_COURSES[1]!.gates[0]!;
    expect(nearestCourse(g.x, g.y, g.z)).toBe(2);
    expect(nearestCourse(g.x + 1000, g.y, g.z)).toBe(0);
  });

  it('invites only a player up at a jump, not one walking the streets under it', () => {
    const hop = SKYDIVE_COURSES[0]!;
    const g = hop.gates[0]!;
    // The mainland spawn and the street under the hotel: Maravela Hop's first ring is overhead, but no invitation.
    expect(inviteCourse(0, 1, 0)).toBe(0);
    expect(inviteCourse(g.x, 1, g.z)).toBe(0);
    // On the hotel roof (or flying past at that height) it invites.
    expect(inviteCourse(hop.start.x, g.y + 6, hop.start.z)).toBe(hop.id);
    // Up high but far away: nothing.
    expect(inviteCourse(g.x + 500, g.y, g.z)).toBe(0);
  });
});
