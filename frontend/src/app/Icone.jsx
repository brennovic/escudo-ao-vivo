// Ícones de linha do Veraz Jovem (Lucide, ISC). Um só estilo no app inteiro: traço 2, cantos redondos.
// Uso: <Icone nome="ScanSearch" /> — os dados (JSON) guardam só o nome.
// Decorativo por padrão (aria-hidden); passe `rotulo` quando o ícone for a única informação.
import {
  ArrowRight, Award, BookOpen, Bot, Briefcase, ChartColumn, Check, Circle, CircleAlert, CircleDot, CircleCheck, CircleHelp, CircleX,
  Clapperboard, Copy, Download, Droplet, Ear, Eraser, ExternalLink, Eye, FileText, FlaskConical, GraduationCap,
  Handshake, House, Info, Layers, Lightbulb, Link2, ListChecks, Lock, Mail, MessageSquareText, Mic,
  Newspaper, OctagonX, Paperclip, Play, Presentation, RotateCcw, Scale, ScanEye, ScanSearch, Search, Settings2,
  Shield, ShieldCheck, Smartphone, Sparkles, Target, Timer, Trash2, TriangleAlert, Trophy, UserRound,
  Users, X, Zap,
} from "lucide-react";

export const ICONES = {
  ArrowRight, Award, BookOpen, Bot, Briefcase, ChartColumn, Check, Circle, CircleAlert, CircleDot, CircleCheck, CircleHelp, CircleX,
  Clapperboard, Copy, Download, Droplet, Ear, Eraser, ExternalLink, Eye, FileText, FlaskConical, GraduationCap,
  Handshake, House, Info, Layers, Lightbulb, Link2, ListChecks, Lock, Mail, MessageSquareText, Mic,
  Newspaper, OctagonX, Paperclip, Play, Presentation, RotateCcw, Scale, ScanEye, ScanSearch, Search, Settings2,
  Shield, ShieldCheck, Smartphone, Sparkles, Target, Timer, Trash2, TriangleAlert, Trophy, UserRound,
  Users, X, Zap,
};

export default function Icone({ nome, tamanho = 20, rotulo, className = "", traco = 2, ...resto }) {
  const Comp = ICONES[nome];
  if (!Comp) return null;
  return (
    <Comp
      size={tamanho}
      strokeWidth={traco}
      className={`icone ${className}`.trim()}
      aria-hidden={rotulo ? undefined : "true"}
      aria-label={rotulo}
      role={rotulo ? "img" : undefined}
      focusable="false"
      {...resto}
    />
  );
}
