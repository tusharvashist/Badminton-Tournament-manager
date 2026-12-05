'use client';

import React from 'react';
import { Tournament, DrawBracketResponse, DrawMatchResponse } from '@/lib/api';

interface PrintableDrawSheetProps {
  tournament: Tournament | null;
  categoryTitle: string;
  categoryCode: string;
  bracket: DrawBracketResponse | null;
}

function formatEntryName(entry?: DrawMatchResponse['slot_a_entry'] | null, isByeMatch?: boolean): string {
  if (!entry) {
    return isByeMatch ? 'BYE' : 'TBD';
  }
  if (entry.player2_name) {
    return `${entry.player1_name} & ${entry.player2_name}`;
  }
  return entry.player1_name;
}

export default function PrintableDrawSheet({
  tournament,
  categoryTitle,
  categoryCode,
  bracket,
}: PrintableDrawSheetProps) {
  if (!bracket || !bracket.rounds || bracket.rounds.length === 0) {
    return null;
  }

  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const venueLine = [
    tournament?.venue_name || tournament?.venue,
    tournament?.city && !(tournament?.venue || '').toLowerCase().includes(tournament.city.toLowerCase())
      ? tournament.city
      : null,
  ]
    .filter(Boolean)
    .join(', ');

  const rounds = bracket.rounds;
  const isCompact = (bracket.bracket_size || 16) >= 32;

  return (
    <section
      aria-label="Official Printable Tournament Draw Sheet"
      className="printable-draw-sheet hidden print:block bg-white text-black w-full"
    >
      {/* Official Notice-Board Header */}
      <div className="border-b-2 border-black pb-2 mb-3 flex items-start justify-between gap-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-gray-700">
            Official Tournament Knockout Draw Sheet
          </div>
          <h1 className="text-xl font-black text-black leading-tight mt-0.5">
            {tournament?.title || 'Badminton Tournament'}
          </h1>
          <div className="text-xs font-bold text-black mt-0.5">
            Category: <span className="font-mono">{categoryCode}</span> — {categoryTitle}
          </div>
          <div className="text-[10px] text-gray-800 mt-0.5">
            Venue: {venueLine || 'Tournament Arena'}
            {tournament?.start_date ? ` • Dates: ${tournament.start_date} to ${tournament.end_date}` : ''}
            {tournament?.age_cutoff_date ? ` • Age Cutoff: ${tournament.age_cutoff_date}` : ''}
          </div>
        </div>

        <div className="text-right text-[10px] text-black shrink-0 border border-black px-2.5 py-1.5 bg-gray-100">
          <div className="font-black uppercase tracking-wider">
            Draw Size: {bracket.bracket_size} Slots
          </div>
          <div className="text-gray-800 mt-0.5">Rounds: {rounds.length}</div>
          <div className="text-gray-800">Generated: {generatedDate}</div>
        </div>
      </div>

      {/* Side-by-Side Landscape Bracket Columns */}
      <div className="flex items-stretch gap-2 w-full">
        {rounds.map((round) => (
          <div key={round.round_number} className="flex-1 min-w-0 flex flex-col">
            {/* Round Header */}
            <div className="border border-black bg-gray-200 text-black text-center py-1 px-1 mb-2">
              <div className="text-[10px] font-black uppercase tracking-wider truncate">
                {round.round_name}
              </div>
              <div className="text-[8px] font-semibold text-gray-700">
                {round.matches.length} {round.matches.length === 1 ? 'Match' : 'Matches'}
              </div>
            </div>

            {/* Vertically Spaced Matches in Column */}
            <div className="flex-1 flex flex-col justify-around gap-1.5">
              {round.matches.map((m) => {
                const isAWinner =
                  Boolean(m.winner_entry_id) &&
                  Boolean(m.slot_a_entry_id) &&
                  String(m.winner_entry_id) === String(m.slot_a_entry_id);
                const isBWinner =
                  Boolean(m.winner_entry_id) &&
                  Boolean(m.slot_b_entry_id) &&
                  String(m.winner_entry_id) === String(m.slot_b_entry_id);

                const nameA = formatEntryName(m.slot_a_entry, m.is_bye && !m.slot_a_entry);
                const nameB = formatEntryName(m.slot_b_entry, m.is_bye && !m.slot_b_entry);

                const clubA = m.slot_a_entry?.club_or_pool_group || m.slot_a_entry?.player1_city;
                const clubB = m.slot_b_entry?.club_or_pool_group || m.slot_b_entry?.player1_city;

                return (
                  <div
                    key={m.id}
                    className="border border-black bg-white text-black break-inside-avoid"
                  >
                    {/* Match Header */}
                    <div className="flex items-center justify-between px-1.5 py-0.5 bg-gray-100 border-b border-gray-400 text-[8px] font-bold">
                      <span className="font-mono">M{m.match_number}</span>
                      <span>
                        {m.is_bye
                          ? 'BYE'
                          : m.court_number
                          ? m.court_number
                          : 'Court: ____'}
                      </span>
                    </div>

                    {/* Slot A */}
                    <div
                      className={`px-1.5 ${isCompact ? 'py-0.5' : 'py-1'} border-b border-gray-300 flex items-start justify-between gap-1 ${
                        isAWinner ? 'bg-gray-100 font-bold' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[9px] leading-tight text-black break-words">
                          {m.slot_a_entry?.seed_rank ? (
                            <span className="font-mono font-black mr-1">
                              [{m.slot_a_entry.seed_rank}]
                            </span>
                          ) : null}
                          <span className={m.slot_a_entry ? 'font-semibold' : 'italic text-gray-600'}>
                            {nameA}
                          </span>
                        </div>
                        {clubA && (
                          <div className="text-[7.5px] text-gray-700 leading-tight truncate">
                            {clubA}
                          </div>
                        )}
                      </div>
                      {isAWinner && <span className="text-[9px] font-black">✓</span>}
                    </div>

                    {/* Slot B */}
                    <div
                      className={`px-1.5 ${isCompact ? 'py-0.5' : 'py-1'} flex items-start justify-between gap-1 ${
                        isBWinner ? 'bg-gray-100 font-bold' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[9px] leading-tight text-black break-words">
                          {m.slot_b_entry?.seed_rank ? (
                            <span className="font-mono font-black mr-1">
                              [{m.slot_b_entry.seed_rank}]
                            </span>
                          ) : null}
                          <span className={m.slot_b_entry ? 'font-semibold' : 'italic text-gray-600'}>
                            {nameB}
                          </span>
                        </div>
                        {clubB && (
                          <div className="text-[7.5px] text-gray-700 leading-tight truncate">
                            {clubB}
                          </div>
                        )}
                      </div>
                      {isBWinner && <span className="text-[9px] font-black">✓</span>}
                    </div>

                    {/* Match-Day Officials Court & Score Write-in Line */}
                    <div className="px-1.5 py-0.5 bg-gray-50 border-t border-gray-400 text-[7.5px] font-mono text-black">
                      {m.is_bye ? (
                        <span>BYE — Auto-Advance</span>
                      ) : m.score_text ? (
                        <span>
                          {m.court_number ? `${m.court_number} | ` : 'Court: ___ | '}
                          Score: {m.score_text}
                        </span>
                      ) : (
                        <span>Court: ___  Score: ____________</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Officials Footer */}
      <div className="mt-4 pt-2 border-t border-black flex items-center justify-between text-[9px] text-black">
        <div>Generated by ShuttlePro Tournament Engine • Official Notice-Board Copy</div>
        <div className="flex items-center gap-8 font-semibold">
          <span>Chief Referee: ____________________</span>
          <span>Tournament Director: ____________________</span>
        </div>
      </div>
    </section>
  );
}
