-- Um nome ouvido numa chamada fica por confirmar até alguém da equipa o validar.
alter table contacts add column name_confirmed boolean not null default true;
