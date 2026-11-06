import { Button } from '@atomic/atm.button';
import { style as buttonStyle } from '@atomic/atm.button/button.component.style';
import { FaIcon } from '@atomic/atm.fa-icon';
import { H1 } from '@atomic/atm.typography';
import { Col, Row } from '@atomic/obj.grid';
import { useTheme } from '@core/theme/use-theme';

interface QuestBoardHeaderProps {
  onCreateClick: () => void;
}

export const QuestBoardHeader = ({ onCreateClick }: QuestBoardHeaderProps) => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <Row cols={12} className="items-end">
      <Col sm={7}>
        <span className="font-secondary block text-[12px] tracking-[0.2em]" style={{ color: 'var(--ouro-escuro)' }}>
          TAQTILE · DESAFIO DE ESTÁGIO
        </span>
        <H1 className="font-secondary mt-xs mb-0 text-[40px] leading-[1.05] font-bold tracking-[0.02em]">
          Quadro da Guilda
        </H1>
      </Col>
      <Col sm={5} className="flex flex-wrap justify-end gap-sm">
        <button
          type="button"
          aria-pressed={isDark}
          onClick={toggleTheme}
          className={buttonStyle({ variant: 'neutral', outlined: true })}>
          Tema escuro
        </button>
        <Button variant="cta" onClick={onCreateClick} className="shrink-0">
          <FaIcon.StepperPlus />
          Nova missão
        </Button>
      </Col>
    </Row>
  );
};
