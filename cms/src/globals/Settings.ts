import type { GlobalConfig } from 'payload'

import { isAdmin } from '../lib/access'
import { bumpCache } from '../lib/cache'

// Реквизиты для политики ПДн и подвала. Заполняет заказчик.
export const Settings: GlobalConfig = {
  slug: 'settings',
  label: 'Настройки сайта',
  admin: { group: 'Администрирование' },
  access: { read: () => true, update: isAdmin },
  hooks: { afterChange: [() => bumpCache()] },
  fields: [
    { name: 'operatorName', label: 'Оператор ПДн (полное наименование)', type: 'text', localized: true, defaultValue: 'Региональное отделение Общероссийского общественно-государственного движения детей и молодёжи «Движение первых» Донецкой Народной Республики' },
    { name: 'operatorAddress', label: 'Адрес оператора', type: 'text', localized: true },
    { name: 'operatorEmail', label: 'E-mail для запросов по ПДн', type: 'email' },
    { name: 'retention', label: 'Срок хранения данных заявок', type: 'text', localized: true, defaultValue: '3 года' },
    { name: 'policyDate', label: 'Дата редакции политики', type: 'date', defaultValue: '2026-10-22' },
  ],
}
