import { DriverLink } from '../components/DriverLink';
import { Screen } from '../components/Screen';
import { TeamLink } from '../components/TeamLink';
import { Table } from '../components/Table';
import table from '../components/Table.module.css';
import type { RecordTable } from '../statsView';

interface RecordsProps {
  readonly tables: readonly RecordTable[];
  readonly onDriver: (driverId: string) => void;
  readonly onTeam: (teamId: string) => void;
  readonly onBack: () => void;
}

export function Records({ tables, onDriver, onTeam, onBack }: RecordsProps) {
  return (
    <Screen
      title="Records"
      actions={
        <button type="button" onClick={onBack}>
          Back
        </button>
      }
    >
      <p>Since the start of this career.</p>
      {tables.map((t) => (
        <Table key={t.title} variant="compact">
          <caption>{t.title}</caption>
          <tbody>
            {t.rows.length === 0 ? (
              <tr>
                <td colSpan={3} className={table.empty}>
                  None yet
                </td>
              </tr>
            ) : (
              t.rows.map((row, index) => (
                <tr key={row.id} className={row.isPlayer ? table.highlight : undefined}>
                  <td>{index + 1}</td>
                  <td>
                    {t.kind === 'driver' ? (
                      <DriverLink driverId={row.id} name={row.name} onDriver={onDriver} />
                    ) : (
                      <TeamLink teamId={row.id} name={row.name} onTeam={onTeam} />
                    )}
                  </td>
                  <td>{row.value}</td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      ))}
    </Screen>
  );
}
