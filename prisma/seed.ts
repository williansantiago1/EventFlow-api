import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import bcrypt from "bcryptjs";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { IdPrefixes } from "../src/lib/index.js";

const rootDir = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
loadEnv({ path: resolve(rootDir, ".env"), override: true });

const DEMO_PASSWORD = "EventFlowDemo123!";
const BCRYPT_ROUNDS = 12;

const ids = {
  buyer: `${IdPrefixes.user}_demo_buyer`,
  organizerUser: `${IdPrefixes.user}_demo_organizer`,
  staff: `${IdPrefixes.user}_demo_staff`,
  credBuyer: `${IdPrefixes.credential}_demo_buyer`,
  credOrganizer: `${IdPrefixes.credential}_demo_organizer`,
  credStaff: `${IdPrefixes.credential}_demo_staff`,
  organizer: `${IdPrefixes.organizer}_demo`,
  memberBruno: `${IdPrefixes.organizerMember}_demo_owner`,
  memberCarla: `${IdPrefixes.organizerMember}_demo_checkin`,
  catMusic: `${IdPrefixes.category}_demo_musica`,
  catTech: `${IdPrefixes.category}_demo_tecnologia`,
  catSports: `${IdPrefixes.category}_demo_esportes`,
  event: `${IdPrefixes.event}_demo`,
  location: `${IdPrefixes.location}_demo`,
  lot: `${IdPrefixes.lot}_demo`,
  offer: `${IdPrefixes.offer}_demo`,
  inventory: `${IdPrefixes.inventory}_demo`,
  eventTech: `${IdPrefixes.event}_demo_tech`,
  locationTech: `${IdPrefixes.location}_demo_tech`,
  lotTech: `${IdPrefixes.lot}_demo_tech`,
  offerTech: `${IdPrefixes.offer}_demo_tech`,
  inventoryTech: `${IdPrefixes.inventory}_demo_tech`,
  eventSports: `${IdPrefixes.event}_demo_sports`,
  locationSports: `${IdPrefixes.location}_demo_sports`,
  lotSports: `${IdPrefixes.lot}_demo_sports`,
  offerSports: `${IdPrefixes.offer}_demo_sports`,
  inventorySports: `${IdPrefixes.inventory}_demo_sports`,
  eventJazz: `${IdPrefixes.event}_demo_jazz`,
  locationJazz: `${IdPrefixes.location}_demo_jazz`,
  lotJazz: `${IdPrefixes.lot}_demo_jazz`,
  offerJazz: `${IdPrefixes.offer}_demo_jazz`,
  inventoryJazz: `${IdPrefixes.inventory}_demo_jazz`,
} as const;

const prisma = new PrismaClient();

async function upsertUser(input: {
  id: string;
  credentialId: string;
  email: string;
  name: string;
  passwordHash: string;
}) {
  const user = await prisma.user.upsert({
    where: { email: input.email },
    create: {
      id: input.id,
      email: input.email,
      name: input.name,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
    update: {
      name: input.name,
      status: "ACTIVE",
    },
  });

  await prisma.credential.upsert({
    where: { userId: user.id },
    create: {
      id: input.credentialId,
      userId: user.id,
      passwordHash: input.passwordHash,
    },
    update: {
      passwordHash: input.passwordHash,
    },
  });

  return user;
}

async function upsertCategory(input: { id: string; name: string; slug: string }) {
  return prisma.category.upsert({
    where: { slug: input.slug },
    create: {
      id: input.id,
      name: input.name,
      slug: input.slug,
    },
    update: {
      name: input.name,
    },
  });
}

async function upsertPublishedEvent(input: {
  eventId: string;
  locationId: string;
  lotId: string;
  offerId: string;
  inventoryId: string;
  organizerId: string;
  categoryId: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  startsAt: Date;
  endsAt: Date;
  venueName: string;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  offerName: string;
  offerDescription: string;
  priceCents: number;
  capacity: number;
}) {
  const event = await prisma.event.upsert({
    where: { slug: input.slug },
    create: {
      id: input.eventId,
      organizerId: input.organizerId,
      categoryId: input.categoryId,
      title: input.title,
      slug: input.slug,
      summary: input.summary,
      description: input.description,
      status: "PUBLISHED",
      timezone: "America/Sao_Paulo",
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      publishedAt: new Date(),
    },
    update: {
      organizerId: input.organizerId,
      categoryId: input.categoryId,
      title: input.title,
      summary: input.summary,
      description: input.description,
      status: "PUBLISHED",
      timezone: "America/Sao_Paulo",
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      publishedAt: new Date(),
    },
  });

  await prisma.eventLocation.upsert({
    where: { eventId: event.id },
    create: {
      id: input.locationId,
      eventId: event.id,
      venueName: input.venueName,
      addressLine1: input.addressLine1,
      city: input.city,
      state: input.state,
      country: "BR",
      postalCode: input.postalCode,
    },
    update: {
      venueName: input.venueName,
      addressLine1: input.addressLine1,
      city: input.city,
      state: input.state,
      country: "BR",
      postalCode: input.postalCode,
    },
  });

  await prisma.ticketLot.upsert({
    where: { id: input.lotId },
    create: {
      id: input.lotId,
      eventId: event.id,
      name: "Lote 1",
      status: "ACTIVE",
      sortOrder: 0,
    },
    update: {
      eventId: event.id,
      name: "Lote 1",
      status: "ACTIVE",
      sortOrder: 0,
    },
  });

  await prisma.ticketOffer.upsert({
    where: { id: input.offerId },
    create: {
      id: input.offerId,
      eventId: event.id,
      lotId: input.lotId,
      name: input.offerName,
      description: input.offerDescription,
      priceCents: input.priceCents,
      currency: "BRL",
      status: "ACTIVE",
      maxPerOrder: 10,
    },
    update: {
      eventId: event.id,
      lotId: input.lotId,
      name: input.offerName,
      description: input.offerDescription,
      priceCents: input.priceCents,
      currency: "BRL",
      status: "ACTIVE",
      maxPerOrder: 10,
    },
  });

  await prisma.inventory.upsert({
    where: { offerId: input.offerId },
    create: {
      id: input.inventoryId,
      offerId: input.offerId,
      capacity: input.capacity,
      reserved: 0,
      sold: 0,
    },
    update: {
      capacity: input.capacity,
    },
  });

  return event;
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_ROUNDS);

  const [music, tech, sports] = await Promise.all([
    upsertCategory({ id: ids.catMusic, name: "Música", slug: "musica" }),
    upsertCategory({ id: ids.catTech, name: "Tecnologia", slug: "tecnologia" }),
    upsertCategory({ id: ids.catSports, name: "Esportes", slug: "esportes" }),
  ]);

  const buyer = await upsertUser({
    id: ids.buyer,
    credentialId: ids.credBuyer,
    email: "buyer@eventflow.local",
    name: "Ana Compradora",
    passwordHash,
  });

  const organizerUser = await upsertUser({
    id: ids.organizerUser,
    credentialId: ids.credOrganizer,
    email: "organizer@eventflow.local",
    name: "Bruno Organizador",
    passwordHash,
  });

  const staff = await upsertUser({
    id: ids.staff,
    credentialId: ids.credStaff,
    email: "staff@eventflow.local",
    name: "Carla Staff",
    passwordHash,
  });

  const organizer = await prisma.organizer.upsert({
    where: { slug: "eventflow-demo" },
    create: {
      id: ids.organizer,
      ownerUserId: organizerUser.id,
      name: "EventFlow Demo",
      slug: "eventflow-demo",
      description: "Organizador de demonstração do EventFlow",
    },
    update: {
      ownerUserId: organizerUser.id,
      name: "EventFlow Demo",
      description: "Organizador de demonstração do EventFlow",
    },
  });

  await prisma.organizerMember.upsert({
    where: {
      organizerId_userId: {
        organizerId: organizer.id,
        userId: organizerUser.id,
      },
    },
    create: {
      id: ids.memberBruno,
      organizerId: organizer.id,
      userId: organizerUser.id,
      role: "OWNER",
      status: "ACTIVE",
    },
    update: {
      role: "OWNER",
      status: "ACTIVE",
    },
  });

  await prisma.organizerMember.upsert({
    where: {
      organizerId_userId: {
        organizerId: organizer.id,
        userId: staff.id,
      },
    },
    create: {
      id: ids.memberCarla,
      organizerId: organizer.id,
      userId: staff.id,
      role: "CHECKIN",
      status: "ACTIVE",
    },
    update: {
      role: "CHECKIN",
      status: "ACTIVE",
    },
  });

  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();

  const event = await upsertPublishedEvent({
    eventId: ids.event,
    locationId: ids.location,
    lotId: ids.lot,
    offerId: ids.offer,
    inventoryId: ids.inventory,
    organizerId: organizer.id,
    categoryId: music.id,
    title: "Noite Demo EventFlow",
    slug: "noite-demo-eventflow",
    summary: "Evento de demonstração com ingresso Pista.",
    description: "Show demo para validar reserva, checkout e check-in.",
    startsAt: new Date(now + 14 * day),
    endsAt: new Date(now + 14 * day + 4 * 60 * 60 * 1000),
    venueName: "Arena EventFlow",
    addressLine1: "Av. Paulista, 1000",
    city: "São Paulo",
    state: "SP",
    postalCode: "01310-100",
    offerName: "Pista",
    offerDescription: "Acesso geral à pista",
    priceCents: 7500,
    capacity: 50,
  });

  const techSummit = await upsertPublishedEvent({
    eventId: ids.eventTech,
    locationId: ids.locationTech,
    lotId: ids.lotTech,
    offerId: ids.offerTech,
    inventoryId: ids.inventoryTech,
    organizerId: organizer.id,
    categoryId: tech.id,
    title: "Tech Summit São Paulo",
    slug: "tech-summit-sao-paulo",
    summary: "Palestras sobre produto, engajamento e sistemas distribuídos.",
    description: "Conferência de um dia com tracks de backend, frontend e plataforma.",
    startsAt: new Date(now + 21 * day),
    endsAt: new Date(now + 21 * day + 8 * 60 * 60 * 1000),
    venueName: "Centro de Convenções Faria Lima",
    addressLine1: "Av. Faria Lima, 3000",
    city: "São Paulo",
    state: "SP",
    postalCode: "04538-132",
    offerName: "Inteira",
    offerDescription: "Acesso a todas as salas",
    priceCents: 18900,
    capacity: 200,
  });

  const corrida = await upsertPublishedEvent({
    eventId: ids.eventSports,
    locationId: ids.locationSports,
    lotId: ids.lotSports,
    offerId: ids.offerSports,
    inventoryId: ids.inventorySports,
    organizerId: organizer.id,
    categoryId: sports.id,
    title: "Corrida Parque Ibirapuera 10K",
    slug: "corrida-ibirapuera-10k",
    summary: "Prova de rua com kit e medalha.",
    description: "Largada às 7h no Parque Ibirapuera. Inclui chip de cronometragem.",
    startsAt: new Date(now + 30 * day),
    endsAt: new Date(now + 30 * day + 5 * 60 * 60 * 1000),
    venueName: "Parque Ibirapuera",
    addressLine1: "Av. Pedro Álvares Cabral, s/n",
    city: "São Paulo",
    state: "SP",
    postalCode: "04094-050",
    offerName: "Inscrição 10K",
    offerDescription: "Kit + medalha",
    priceCents: 9900,
    capacity: 500,
  });

  const jazz = await upsertPublishedEvent({
    eventId: ids.eventJazz,
    locationId: ids.locationJazz,
    lotId: ids.lotJazz,
    offerId: ids.offerJazz,
    inventoryId: ids.inventoryJazz,
    organizerId: organizer.id,
    categoryId: music.id,
    title: "Jazz na Praça",
    slug: "jazz-na-praca",
    summary: "Sessão ao ar livre com trio e food trucks.",
    description: "Música ao vivo no fim da tarde. Crianças até 10 anos não pagam.",
    startsAt: new Date(now + 10 * day),
    endsAt: new Date(now + 10 * day + 3 * 60 * 60 * 1000),
    venueName: "Praça da Liberdade",
    addressLine1: "Praça da Liberdade, s/n",
    city: "Belo Horizonte",
    state: "MG",
    postalCode: "30140-010",
    offerName: "Pista",
    offerDescription: "Área livre",
    priceCents: 4500,
    capacity: 120,
  });

  console.log("EventFlow demo seed complete.");
  console.log(`  Buyer:      ${buyer.email}`);
  console.log(`  Organizer:  ${organizerUser.email}`);
  console.log(`  Staff:      ${staff.email}`);
  console.log(`  Password:   ${DEMO_PASSWORD}`);
  console.log(`  Events:`);
  console.log(`    - ${event.slug}`);
  console.log(`    - ${techSummit.slug}`);
  console.log(`    - ${corrida.slug}`);
  console.log(`    - ${jazz.slug}`);
  console.log(`  Organizer:  ${organizer.slug} (${organizer.id})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
