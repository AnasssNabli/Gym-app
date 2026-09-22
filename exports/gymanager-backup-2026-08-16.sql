--
-- PostgreSQL database dump
--

\restrict hwHpIZn5SwpaRBBUkFIYyb8e8b1TcIGBbwTTWQnvDdOKaS9CNNg1kthaBLEie7T

-- Dumped from database version 16.10
-- Dumped by pg_dump version 16.10

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: access_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.access_status AS ENUM (
    'granted',
    'denied'
);


--
-- Name: closure_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.closure_status AS ENUM (
    'pending',
    'closed'
);


--
-- Name: expense_category; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.expense_category AS ENUM (
    'rent',
    'salary',
    'electricity',
    'equipment',
    'maintenance',
    'cleaning',
    'transport',
    'plumbing',
    'technician',
    'supplies',
    'wifi',
    'other'
);


--
-- Name: gender; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.gender AS ENUM (
    'male',
    'female'
);


--
-- Name: member_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.member_status AS ENUM (
    'active',
    'inactive'
);


--
-- Name: payment_method; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.payment_method AS ENUM (
    'cash',
    'card',
    'transfer',
    'check'
);


--
-- Name: subscription_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.subscription_status AS ENUM (
    'active',
    'expired',
    'cancelled',
    'paused'
);


--
-- Name: user_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.user_role AS ENUM (
    'admin',
    'agent'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: access_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.access_logs (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    member_id character varying,
    access_code text NOT NULL,
    access_time timestamp without time zone DEFAULT now() NOT NULL,
    status public.access_status NOT NULL
);


--
-- Name: clubs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clubs (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    address text,
    phone text,
    email text
);


--
-- Name: daily_closures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_closures (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    date text NOT NULL,
    total_income numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    total_expenses numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    total_trial_sessions numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    net_amount numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    transfer_method text,
    transfer_reference text,
    notes text,
    closed_by character varying,
    status public.closure_status DEFAULT 'pending'::public.closure_status NOT NULL,
    closed_at timestamp without time zone,
    date_end text
);


--
-- Name: expenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.expenses (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    title text NOT NULL,
    category public.expense_category NOT NULL,
    amount numeric(10,2) NOT NULL,
    date text NOT NULL,
    description text
);


--
-- Name: fixed_expenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fixed_expenses (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    title text NOT NULL,
    category public.expense_category NOT NULL,
    amount numeric(10,2) NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: hik_devices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hik_devices (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    name text NOT NULL,
    ip text NOT NULL,
    port integer DEFAULT 80,
    username text DEFAULT 'admin'::text NOT NULL,
    password text NOT NULL,
    is_active boolean DEFAULT true,
    role character varying(20) DEFAULT 'entrance'::character varying,
    door_no integer DEFAULT 1
);


--
-- Name: members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.members (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    phone text,
    cin text,
    birth_date text,
    registration_date text NOT NULL,
    status public.member_status DEFAULT 'inactive'::public.member_status NOT NULL,
    access_code text NOT NULL,
    photo text,
    gender public.gender,
    notes text,
    balance numeric(10,2) DEFAULT '0'::numeric,
    member_number integer NOT NULL,
    address text,
    wa_sent_count integer DEFAULT 0,
    is_beginner boolean DEFAULT false,
    referred_by_id character varying,
    referral_reward_applied boolean DEFAULT false
);


--
-- Name: members_member_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.members_member_number_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: members_member_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.members_member_number_seq OWNED BY public.members.member_number;


--
-- Name: packs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.packs (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    name text NOT NULL,
    duration_days integer NOT NULL,
    price numeric(10,2) NOT NULL
);


--
-- Name: payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payments (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    subscription_id character varying NOT NULL,
    member_id character varying NOT NULL,
    amount numeric(10,2) NOT NULL,
    method public.payment_method NOT NULL,
    reference text,
    comment text,
    date text NOT NULL,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscriptions (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    member_id character varying NOT NULL,
    type text NOT NULL,
    start_date text NOT NULL,
    end_date text NOT NULL,
    total_amount numeric(10,2) NOT NULL,
    paid_amount numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    status public.subscription_status DEFAULT 'active'::public.subscription_status NOT NULL,
    is_renewal boolean DEFAULT false,
    is_trial_session boolean DEFAULT false,
    created_at text,
    pack_id character varying
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    username text NOT NULL,
    password text NOT NULL,
    display_name text,
    role public.user_role DEFAULT 'admin'::public.user_role NOT NULL,
    permissions text[],
    created_at timestamp without time zone DEFAULT now(),
    club_id character varying
);


--
-- Name: members member_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members ALTER COLUMN member_number SET DEFAULT nextval('public.members_member_number_seq'::regclass);


--
-- Data for Name: access_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.access_logs (id, club_id, member_id, access_code, access_time, status) FROM stdin;
0653604f-477b-4682-ac4a-5f5c8eb18084	00193ee1-a52b-4529-8f36-959c2fd3dd81	02f6867e-3203-4c0d-9a67-c5be549378de	YB001234	2026-02-13 18:08:56.919488	granted
53c00aaf-5660-4a29-b802-bafe0197b2ba	00193ee1-a52b-4529-8f36-959c2fd3dd81	bf984a0c-6786-4ad3-a818-d3680876aa47	FA005678	2026-02-13 18:08:56.922579	granted
90cc0a78-65c3-464b-9a97-040c9958aa6a	00193ee1-a52b-4529-8f36-959c2fd3dd81	\N	INVALID1	2026-02-13 18:08:56.925718	denied
8258a7e8-fd29-4fe1-87ac-3eaf28accba1	00193ee1-a52b-4529-8f36-959c2fd3dd81	cb14b3dc-86c0-42f0-a0f1-085e583b361d	OT009012	2026-02-13 18:08:56.929151	granted
\.


--
-- Data for Name: clubs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.clubs (id, name, address, phone, email) FROM stdin;
00193ee1-a52b-4529-8f36-959c2fd3dd81	Titan Gym Downtown	123 Avenue Mohammed V, Casablanca	+212 522 123 456	downtown@titangym.ma
690d6634-4043-4b7a-887a-5dd86b228e51	Titan Gym Maarif	45 Rue Ibnou Sina, Maarif, Casablanca	+212 522 789 012	maarif@titangym.ma
\.


--
-- Data for Name: daily_closures; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.daily_closures (id, club_id, date, total_income, total_expenses, total_trial_sessions, net_amount, transfer_method, transfer_reference, notes, closed_by, status, closed_at, date_end) FROM stdin;
\.


--
-- Data for Name: expenses; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.expenses (id, club_id, title, category, amount, date, description) FROM stdin;
d4babce7-e097-4b8f-84c1-f0e85f1d1cae	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly Rent	rent	8000.00	2026-01-12	Downtown location monthly rent
4ef7d90b-75df-41f1-a0f7-ca71f831faed	00193ee1-a52b-4529-8f36-959c2fd3dd81	Electricity Bill	electricity	1200.00	2026-02-11	Monthly electricity
858fe238-4db5-4f67-abc5-701e52769dd0	00193ee1-a52b-4529-8f36-959c2fd3dd81	New Dumbbells Set	equipment	3500.00	2026-02-10	Set of rubber hex dumbbells 5-50kg
f59af840-38c2-4efb-b806-43002e9b4b50	00193ee1-a52b-4529-8f36-959c2fd3dd81	Trainer Salary - Ahmed	salary	5000.00	2026-01-12	Personal trainer monthly salary
fb7a8e42-4136-448f-9e3f-7c168a8121e0	00193ee1-a52b-4529-8f36-959c2fd3dd81	AC Maintenance	maintenance	800.00	2026-02-12	Annual air conditioning service
96ada853-c6d1-41f7-94e1-f81cb4c750f4	690d6634-4043-4b7a-887a-5dd86b228e51	Monthly Rent	rent	6000.00	2026-01-12	Maarif location rent
92b0995c-48e1-41d8-922f-2448becaa6fb	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly Rent	rent	8000.00	2026-01-13	Downtown location monthly rent
0eebcd1e-4155-4cbd-a4d9-5efe4184b6ed	00193ee1-a52b-4529-8f36-959c2fd3dd81	Electricity Bill	electricity	1200.00	2026-02-12	Monthly electricity
0776b04a-0e23-49f4-b0ce-8254bd8de852	00193ee1-a52b-4529-8f36-959c2fd3dd81	New Dumbbells Set	equipment	3500.00	2026-02-11	Set of rubber hex dumbbells 5-50kg
27db75c7-4774-4f1a-ad4c-1cdd8e91aabc	00193ee1-a52b-4529-8f36-959c2fd3dd81	Trainer Salary - Ahmed	salary	5000.00	2026-01-13	Personal trainer monthly salary
b6308afd-1bf4-4de2-9dbf-fde7b4a436bf	00193ee1-a52b-4529-8f36-959c2fd3dd81	AC Maintenance	maintenance	800.00	2026-02-13	Annual air conditioning service
96287ffd-3b99-4d1c-bde4-e20a7cf20ff1	690d6634-4043-4b7a-887a-5dd86b228e51	Monthly Rent	rent	6000.00	2026-01-13	Maarif location rent
bed3f6e8-a4c5-47d7-a1d2-9092e4b61b73	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly Rent	rent	8000.00	2026-01-13	Downtown location monthly rent
afd2a842-525b-4249-b652-008a2f135177	00193ee1-a52b-4529-8f36-959c2fd3dd81	Electricity Bill	electricity	1200.00	2026-02-12	Monthly electricity
cddc22e3-cc86-40a2-85c7-bc9408696950	00193ee1-a52b-4529-8f36-959c2fd3dd81	New Dumbbells Set	equipment	3500.00	2026-02-11	Set of rubber hex dumbbells 5-50kg
f02853db-c8f3-4ad2-b377-585b0246d8cb	00193ee1-a52b-4529-8f36-959c2fd3dd81	Trainer Salary - Ahmed	salary	5000.00	2026-01-13	Personal trainer monthly salary
5c889e68-bda6-433f-8a76-dbc3a1371b8a	00193ee1-a52b-4529-8f36-959c2fd3dd81	AC Maintenance	maintenance	800.00	2026-02-13	Annual air conditioning service
b94d8755-29f2-4ac8-bb2b-10bc3bb177d8	690d6634-4043-4b7a-887a-5dd86b228e51	Monthly Rent	rent	6000.00	2026-01-13	Maarif location rent
23e6cec9-4d14-4bc3-ba91-eb6aae2d04b2	00193ee1-a52b-4529-8f36-959c2fd3dd81	Test Rent Eq5d0F	rent	5000.00	2026-02-15	Monthly rent
\.


--
-- Data for Name: fixed_expenses; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.fixed_expenses (id, club_id, title, category, amount, description, is_active) FROM stdin;
49e6c2ef-8724-4ab6-a87e-0dd1bf27edc8	00193ee1-a52b-4529-8f36-959c2fd3dd81	Test Rent Eq5d0F	rent	5000.00	Monthly rent	t
\.


--
-- Data for Name: hik_devices; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.hik_devices (id, club_id, name, ip, port, username, password, is_active, role, door_no) FROM stdin;
\.


--
-- Data for Name: members; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.members (id, club_id, first_name, last_name, phone, cin, birth_date, registration_date, status, access_code, photo, gender, notes, balance, member_number, address, wa_sent_count, is_beginner, referred_by_id, referral_reward_applied) FROM stdin;
b3e67a88-576d-448f-bcad-3aa170ceda1b	00193ee1-a52b-4529-8f36-959c2fd3dd81	Amina	Chraibi	+212 664 444 444	BJ901234	2000-01-05	2026-02-13	inactive	AC003456	\N	\N	\N	0.00	9	\N	0	f	\N	f
1a5106bf-a183-4f75-8846-6a475823e6f0	690d6634-4043-4b7a-887a-5dd86b228e51	Karim	Idrissi	+212 665 555 555	BL567890	1993-09-18	2026-01-13	active	KI007890	\N	\N	\N	0.00	10	\N	0	f	\N	f
cb14b3dc-86c0-42f0-a0f1-085e583b361d	00193ee1-a52b-4529-8f36-959c2fd3dd81	Omar	Tazi	+212 663 333 333	BK345678	1990-11-10	2026-02-13	inactive	OT009012	\N	\N	\N	0.00	8	\N	0	f	\N	f
02f6867e-3203-4c0d-9a67-c5be549378de	00193ee1-a52b-4529-8f36-959c2fd3dd81	Youssef	Bennani	+212 661 111 111	BH123456	1995-03-15	2026-01-13	inactive	YB001234	\N	\N	\N	0.00	6	\N	0	f	\N	f
5f4a49a0-6e9e-420b-86e5-23edbb045ab0	00193ee1-a52b-4529-8f36-959c2fd3dd81	TestCredit	Member_1v380k	0600000000			2026-02-15	inactive	FC100		male		0.00	11		0	f	\N	f
1d52c7fe-8493-4cbd-b9eb-b248654ab3e2	00193ee1-a52b-4529-8f36-959c2fd3dd81	PhotoTest	User	0699999999	\N	\N	2026-02-20	inactive	FC102	data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAEsASwDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCcAI9BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//Z	\N	\N	0.00	13	\N	0	f	\N	f
bf984a0c-6786-4ad3-a818-d3680876aa47	00193ee1-a52b-4529-8f36-959c2fd3dd81	Fatima	El Amrani	+212 662 222 222	BE789012	1998-07-22	2026-01-13	inactive	FA005678	\N	\N	\N	0.00	7	\N	0	f	\N	f
d9485296-424c-48b4-8778-5ecb44b3cd8e	00193ee1-a52b-4529-8f36-959c2fd3dd81	TimeTest	Member_m6W8cP	0611111111			2026-02-15T02:21:05.682Z	inactive	FC101		male		0.00	12		0	f	\N	f
\.


--
-- Data for Name: packs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.packs (id, club_id, name, duration_days, price) FROM stdin;
0089fef2-8fce-447f-ba96-2e9a1f68ac69	00193ee1-a52b-4529-8f36-959c2fd3dd81	3 Months	90	500.00
e371c9fe-055e-4ccc-93d9-1f11b41dc69b	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly	30	250.00
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.payments (id, club_id, subscription_id, member_id, amount, method, reference, comment, date, created_at) FROM stdin;
2056d5b2-bc29-421f-bdda-221148fc2693	00193ee1-a52b-4529-8f36-959c2fd3dd81	51857872-f448-4c66-a7cb-4fdfc932b600	02f6867e-3203-4c0d-9a67-c5be549378de	300.00	cash	\N	Full monthly payment	2026-01-13	2026-02-26 20:36:56.092908
0ea0ffc6-4b42-4a82-a286-cd4e6831d5fa	00193ee1-a52b-4529-8f36-959c2fd3dd81	caa88444-4411-486d-80b2-c539ffca65af	bf984a0c-6786-4ad3-a818-d3680876aa47	300.00	card	TXN-001	First installment	2026-01-13	2026-02-26 20:36:56.092908
645ab9dc-a15a-45e5-b794-94838b9edc59	00193ee1-a52b-4529-8f36-959c2fd3dd81	caa88444-4411-486d-80b2-c539ffca65af	bf984a0c-6786-4ad3-a818-d3680876aa47	200.00	cash	\N	Second installment	2026-02-12	2026-02-26 20:36:56.092908
e3364e8f-5d69-42aa-bc7d-f94da1bf714e	00193ee1-a52b-4529-8f36-959c2fd3dd81	1fc40e22-f50f-4834-895d-7b8344417705	cb14b3dc-86c0-42f0-a0f1-085e583b361d	300.00	transfer	VIR-2024-01	Bank transfer	2026-02-13	2026-02-26 20:36:56.092908
08c22b99-e8e8-4000-93c3-7647c6ef9043	690d6634-4043-4b7a-887a-5dd86b228e51	9aad7b9e-27dc-43e3-8b6b-22a8d855fb5e	1a5106bf-a183-4f75-8846-6a475823e6f0	1000.00	check	CHK-5500	First check	2026-01-13	2026-02-26 20:36:56.092908
eaf6f844-adf9-45da-898d-985a60bdb2ae	690d6634-4043-4b7a-887a-5dd86b228e51	9aad7b9e-27dc-43e3-8b6b-22a8d855fb5e	1a5106bf-a183-4f75-8846-6a475823e6f0	1000.00	cash	\N	Cash payment	2026-02-12	2026-02-26 20:36:56.092908
ca2b120f-2127-4769-9e36-85edb327d95c	00193ee1-a52b-4529-8f36-959c2fd3dd81	1fc40e22-f50f-4834-895d-7b8344417705	cb14b3dc-86c0-42f0-a0f1-085e583b361d	75.00	cash			2026-02-13	2026-02-26 20:36:56.092908
0c891d72-f3d2-4d4c-9f26-f44ed64b7383	00193ee1-a52b-4529-8f36-959c2fd3dd81	caa88444-4411-486d-80b2-c539ffca65af	bf984a0c-6786-4ad3-a818-d3680876aa47	300.00	cash			2026-02-14	2026-02-26 20:36:56.092908
a1584f81-a776-4b33-a1a4-0429e2a59b2b	00193ee1-a52b-4529-8f36-959c2fd3dd81	bae30390-3258-48fb-96a2-8f3c78dc6b37	5f4a49a0-6e9e-420b-86e5-23edbb045ab0	100.00	cash		Auto-created with subscription	2026-02-15	2026-02-26 20:36:56.092908
10222a84-aa6f-412b-bec1-b71626f667a3	00193ee1-a52b-4529-8f36-959c2fd3dd81	bae30390-3258-48fb-96a2-8f3c78dc6b37	5f4a49a0-6e9e-420b-86e5-23edbb045ab0	400.00	cash			2026-02-15	2026-02-26 20:36:56.092908
2268303e-a910-40a9-ad20-1403ead7bdb1	00193ee1-a52b-4529-8f36-959c2fd3dd81	85d264c3-6be2-478d-9939-38961b317500	d9485296-424c-48b4-8778-5ecb44b3cd8e	500.00	cash		Auto-created with subscription	2026-02-15	2026-02-26 20:36:56.092908
74c843af-9e52-4acc-8af9-af4b617ca8fd	00193ee1-a52b-4529-8f36-959c2fd3dd81	b7a817bc-f3c3-4353-a536-68c3b2a4e024	1d52c7fe-8493-4cbd-b9eb-b248654ab3e2	250.00	cash		Auto-created with subscription	2026-03-12	2026-03-12 22:44:50.65385
\.


--
-- Data for Name: subscriptions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.subscriptions (id, club_id, member_id, type, start_date, end_date, total_amount, paid_amount, status, is_renewal, is_trial_session, created_at, pack_id) FROM stdin;
51857872-f448-4c66-a7cb-4fdfc932b600	00193ee1-a52b-4529-8f36-959c2fd3dd81	02f6867e-3203-4c0d-9a67-c5be549378de	monthly	2026-01-13	2026-03-13	300.00	300.00	active	f	f	\N	\N
9aad7b9e-27dc-43e3-8b6b-22a8d855fb5e	690d6634-4043-4b7a-887a-5dd86b228e51	1a5106bf-a183-4f75-8846-6a475823e6f0	yearly	2026-01-13	2027-01-01	2500.00	2000.00	active	f	f	\N	\N
1fc40e22-f50f-4834-895d-7b8344417705	00193ee1-a52b-4529-8f36-959c2fd3dd81	cb14b3dc-86c0-42f0-a0f1-085e583b361d	monthly	2026-02-13	2026-03-13	300.00	375.00	active	f	f	\N	\N
caa88444-4411-486d-80b2-c539ffca65af	00193ee1-a52b-4529-8f36-959c2fd3dd81	bf984a0c-6786-4ad3-a818-d3680876aa47	3months	2026-01-13	2026-05-13	800.00	800.00	active	f	f	\N	\N
bae30390-3258-48fb-96a2-8f3c78dc6b37	00193ee1-a52b-4529-8f36-959c2fd3dd81	5f4a49a0-6e9e-420b-86e5-23edbb045ab0	3 Months	2026-02-15	2026-03-15	500.00	500.00	active	f	f	\N	\N
85d264c3-6be2-478d-9939-38961b317500	00193ee1-a52b-4529-8f36-959c2fd3dd81	d9485296-424c-48b4-8778-5ecb44b3cd8e	standard	2026-02-15T02:22:00.337Z	2026-05-16T02:22:00.337Z	500.00	500.00	active	f	f	2026-02-15T02:22:00.337Z	\N
b7a817bc-f3c3-4353-a536-68c3b2a4e024	00193ee1-a52b-4529-8f36-959c2fd3dd81	1d52c7fe-8493-4cbd-b9eb-b248654ab3e2	Monthly	2026-03-12	2026-04-12	250.00	250.00	active	f	f	2026-03-12T22:44:47.996Z	\N
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, username, password, display_name, role, permissions, created_at, club_id) FROM stdin;
762e1198-fc69-4620-b9db-7a382e35c2b5	admin	$2b$10$McCXMzxuPJFAltOt9lFO1.eWPYjHwoogfypsDxtGNbPXl8TvluKqO	Admin	admin	{dashboard,clubs,members,subscriptions,payments,expenses,agents}	2026-02-12 22:27:55.490787	\N
f178e966-66d3-42b5-ae5e-38e650b27b4d	teststaff	$2b$10$081tnpnVTipGb2XCJbjYnufR4Xa9gJRApY8VgF3iHTZiy9v2mSEPK	Test Staff	agent	{dashboard,members}	2026-02-12 22:39:02.016578	\N
70b9d2f2-b906-4a93-bc5a-da3c387f5a71	downtown_agent_test123	$2b$10$n1Vtt0W7m09C5j2qFuAy2.yKPr4NDp8//iPRwJfzPUOFqSVkRU3OK	Downtown Agent	agent	{dashboard}	2026-02-12 22:53:07.928298	00193ee1-a52b-4529-8f36-959c2fd3dd81
f92e0a61-c766-4b52-a3d3-890ad15dd1de	maarif_agent_test123	$2b$10$qJZIsR8y.6sqgMux9dagCunMVLcFIkQouDxPw9/ccq6s2kMl3EUBW	Maarif Agent	agent	{members}	2026-02-12 22:53:51.68582	690d6634-4043-4b7a-887a-5dd86b228e51
2e02c0e8-d1c4-43f9-8f89-310ba80c0c50	clubtest_agent_456	$2b$10$0soHVeXCmcO6pzMf/BgOju1/92aebX2ZY7cINPmC98rAxI7J5DFGG	Club Test Agent	agent	{dashboard,members}	2026-02-12 22:57:50.66693	00193ee1-a52b-4529-8f36-959c2fd3dd81
\.


--
-- Name: members_member_number_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.members_member_number_seq', 13, true);


--
-- Name: access_logs access_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_logs
    ADD CONSTRAINT access_logs_pkey PRIMARY KEY (id);


--
-- Name: clubs clubs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clubs
    ADD CONSTRAINT clubs_pkey PRIMARY KEY (id);


--
-- Name: daily_closures daily_closures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_closures
    ADD CONSTRAINT daily_closures_pkey PRIMARY KEY (id);


--
-- Name: expenses expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_pkey PRIMARY KEY (id);


--
-- Name: fixed_expenses fixed_expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixed_expenses
    ADD CONSTRAINT fixed_expenses_pkey PRIMARY KEY (id);


--
-- Name: hik_devices hik_devices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hik_devices
    ADD CONSTRAINT hik_devices_pkey PRIMARY KEY (id);


--
-- Name: members members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (id);


--
-- Name: packs packs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packs
    ADD CONSTRAINT packs_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_unique UNIQUE (username);


--
-- Name: access_logs_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX access_logs_club_id_idx ON public.access_logs USING btree (club_id);


--
-- Name: access_logs_member_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX access_logs_member_id_idx ON public.access_logs USING btree (member_id);


--
-- Name: access_logs_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX access_logs_time_idx ON public.access_logs USING btree (club_id, access_time);


--
-- Name: expenses_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX expenses_club_id_idx ON public.expenses USING btree (club_id);


--
-- Name: expenses_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX expenses_date_idx ON public.expenses USING btree (club_id, date);


--
-- Name: members_access_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX members_access_code_idx ON public.members USING btree (club_id, access_code);


--
-- Name: members_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX members_club_id_idx ON public.members USING btree (club_id);


--
-- Name: packs_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX packs_club_id_idx ON public.packs USING btree (club_id);


--
-- Name: payments_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payments_club_id_idx ON public.payments USING btree (club_id);


--
-- Name: payments_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payments_date_idx ON public.payments USING btree (club_id, date);


--
-- Name: payments_member_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payments_member_id_idx ON public.payments USING btree (member_id);


--
-- Name: subscriptions_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_club_id_idx ON public.subscriptions USING btree (club_id);


--
-- Name: subscriptions_end_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_end_date_idx ON public.subscriptions USING btree (club_id, end_date);


--
-- Name: subscriptions_member_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_member_id_idx ON public.subscriptions USING btree (member_id);


--
-- Name: access_logs access_logs_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_logs
    ADD CONSTRAINT access_logs_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: access_logs access_logs_member_id_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_logs
    ADD CONSTRAINT access_logs_member_id_members_id_fk FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- Name: daily_closures daily_closures_closed_by_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_closures
    ADD CONSTRAINT daily_closures_closed_by_users_id_fk FOREIGN KEY (closed_by) REFERENCES public.users(id);


--
-- Name: daily_closures daily_closures_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_closures
    ADD CONSTRAINT daily_closures_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: expenses expenses_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: fixed_expenses fixed_expenses_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixed_expenses
    ADD CONSTRAINT fixed_expenses_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: hik_devices hik_devices_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hik_devices
    ADD CONSTRAINT hik_devices_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: members members_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: packs packs_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packs
    ADD CONSTRAINT packs_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: payments payments_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: payments payments_member_id_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_member_id_members_id_fk FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- Name: payments payments_subscription_id_subscriptions_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_subscription_id_subscriptions_id_fk FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id);


--
-- Name: subscriptions subscriptions_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: subscriptions subscriptions_member_id_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_member_id_members_id_fk FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- PostgreSQL database dump complete
--

\unrestrict hwHpIZn5SwpaRBBUkFIYyb8e8b1TcIGBbwTTWQnvDdOKaS9CNNg1kthaBLEie7T

--
-- PostgreSQL database dump
--

\restrict hwHpIZn5SwpaRBBUkFIYyb8e8b1TcIGBbwTTWQnvDdOKaS9CNNg1kthaBLEie7T

-- Dumped from database version 16.10
-- Dumped by pg_dump version 16.10

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: access_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.access_status AS ENUM (
    'granted',
    'denied'
);


--
-- Name: closure_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.closure_status AS ENUM (
    'pending',
    'closed'
);


--
-- Name: expense_category; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.expense_category AS ENUM (
    'rent',
    'salary',
    'electricity',
    'equipment',
    'maintenance',
    'cleaning',
    'transport',
    'plumbing',
    'technician',
    'supplies',
    'wifi',
    'other'
);


--
-- Name: gender; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.gender AS ENUM (
    'male',
    'female'
);


--
-- Name: member_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.member_status AS ENUM (
    'active',
    'inactive'
);


--
-- Name: payment_method; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.payment_method AS ENUM (
    'cash',
    'card',
    'transfer',
    'check'
);


--
-- Name: subscription_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.subscription_status AS ENUM (
    'active',
    'expired',
    'cancelled',
    'paused'
);


--
-- Name: user_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.user_role AS ENUM (
    'admin',
    'agent'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: access_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.access_logs (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    member_id character varying,
    access_code text NOT NULL,
    access_time timestamp without time zone DEFAULT now() NOT NULL,
    status public.access_status NOT NULL
);


--
-- Name: clubs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clubs (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    address text,
    phone text,
    email text
);


--
-- Name: daily_closures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_closures (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    date text NOT NULL,
    total_income numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    total_expenses numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    total_trial_sessions numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    net_amount numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    transfer_method text,
    transfer_reference text,
    notes text,
    closed_by character varying,
    status public.closure_status DEFAULT 'pending'::public.closure_status NOT NULL,
    closed_at timestamp without time zone,
    date_end text
);


--
-- Name: expenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.expenses (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    title text NOT NULL,
    category public.expense_category NOT NULL,
    amount numeric(10,2) NOT NULL,
    date text NOT NULL,
    description text
);


--
-- Name: fixed_expenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fixed_expenses (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    title text NOT NULL,
    category public.expense_category NOT NULL,
    amount numeric(10,2) NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: hik_devices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hik_devices (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    name text NOT NULL,
    ip text NOT NULL,
    port integer DEFAULT 80,
    username text DEFAULT 'admin'::text NOT NULL,
    password text NOT NULL,
    is_active boolean DEFAULT true,
    role character varying(20) DEFAULT 'entrance'::character varying,
    door_no integer DEFAULT 1
);


--
-- Name: members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.members (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    phone text,
    cin text,
    birth_date text,
    registration_date text NOT NULL,
    status public.member_status DEFAULT 'inactive'::public.member_status NOT NULL,
    access_code text NOT NULL,
    photo text,
    gender public.gender,
    notes text,
    balance numeric(10,2) DEFAULT '0'::numeric,
    member_number integer NOT NULL,
    address text,
    wa_sent_count integer DEFAULT 0,
    is_beginner boolean DEFAULT false,
    referred_by_id character varying,
    referral_reward_applied boolean DEFAULT false
);


--
-- Name: members_member_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.members_member_number_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: members_member_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.members_member_number_seq OWNED BY public.members.member_number;


--
-- Name: packs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.packs (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    name text NOT NULL,
    duration_days integer NOT NULL,
    price numeric(10,2) NOT NULL
);


--
-- Name: payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payments (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    subscription_id character varying NOT NULL,
    member_id character varying NOT NULL,
    amount numeric(10,2) NOT NULL,
    method public.payment_method NOT NULL,
    reference text,
    comment text,
    date text NOT NULL,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscriptions (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    club_id character varying NOT NULL,
    member_id character varying NOT NULL,
    type text NOT NULL,
    start_date text NOT NULL,
    end_date text NOT NULL,
    total_amount numeric(10,2) NOT NULL,
    paid_amount numeric(10,2) DEFAULT '0'::numeric NOT NULL,
    status public.subscription_status DEFAULT 'active'::public.subscription_status NOT NULL,
    is_renewal boolean DEFAULT false,
    is_trial_session boolean DEFAULT false,
    created_at text,
    pack_id character varying
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id character varying DEFAULT gen_random_uuid() NOT NULL,
    username text NOT NULL,
    password text NOT NULL,
    display_name text,
    role public.user_role DEFAULT 'admin'::public.user_role NOT NULL,
    permissions text[],
    created_at timestamp without time zone DEFAULT now(),
    club_id character varying
);


--
-- Name: members member_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members ALTER COLUMN member_number SET DEFAULT nextval('public.members_member_number_seq'::regclass);


--
-- Data for Name: access_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.access_logs (id, club_id, member_id, access_code, access_time, status) FROM stdin;
0653604f-477b-4682-ac4a-5f5c8eb18084	00193ee1-a52b-4529-8f36-959c2fd3dd81	02f6867e-3203-4c0d-9a67-c5be549378de	YB001234	2026-02-13 18:08:56.919488	granted
53c00aaf-5660-4a29-b802-bafe0197b2ba	00193ee1-a52b-4529-8f36-959c2fd3dd81	bf984a0c-6786-4ad3-a818-d3680876aa47	FA005678	2026-02-13 18:08:56.922579	granted
90cc0a78-65c3-464b-9a97-040c9958aa6a	00193ee1-a52b-4529-8f36-959c2fd3dd81	\N	INVALID1	2026-02-13 18:08:56.925718	denied
8258a7e8-fd29-4fe1-87ac-3eaf28accba1	00193ee1-a52b-4529-8f36-959c2fd3dd81	cb14b3dc-86c0-42f0-a0f1-085e583b361d	OT009012	2026-02-13 18:08:56.929151	granted
\.


--
-- Data for Name: clubs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.clubs (id, name, address, phone, email) FROM stdin;
00193ee1-a52b-4529-8f36-959c2fd3dd81	Titan Gym Downtown	123 Avenue Mohammed V, Casablanca	+212 522 123 456	downtown@titangym.ma
690d6634-4043-4b7a-887a-5dd86b228e51	Titan Gym Maarif	45 Rue Ibnou Sina, Maarif, Casablanca	+212 522 789 012	maarif@titangym.ma
\.


--
-- Data for Name: daily_closures; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.daily_closures (id, club_id, date, total_income, total_expenses, total_trial_sessions, net_amount, transfer_method, transfer_reference, notes, closed_by, status, closed_at, date_end) FROM stdin;
\.


--
-- Data for Name: expenses; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.expenses (id, club_id, title, category, amount, date, description) FROM stdin;
d4babce7-e097-4b8f-84c1-f0e85f1d1cae	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly Rent	rent	8000.00	2026-01-12	Downtown location monthly rent
4ef7d90b-75df-41f1-a0f7-ca71f831faed	00193ee1-a52b-4529-8f36-959c2fd3dd81	Electricity Bill	electricity	1200.00	2026-02-11	Monthly electricity
858fe238-4db5-4f67-abc5-701e52769dd0	00193ee1-a52b-4529-8f36-959c2fd3dd81	New Dumbbells Set	equipment	3500.00	2026-02-10	Set of rubber hex dumbbells 5-50kg
f59af840-38c2-4efb-b806-43002e9b4b50	00193ee1-a52b-4529-8f36-959c2fd3dd81	Trainer Salary - Ahmed	salary	5000.00	2026-01-12	Personal trainer monthly salary
fb7a8e42-4136-448f-9e3f-7c168a8121e0	00193ee1-a52b-4529-8f36-959c2fd3dd81	AC Maintenance	maintenance	800.00	2026-02-12	Annual air conditioning service
96ada853-c6d1-41f7-94e1-f81cb4c750f4	690d6634-4043-4b7a-887a-5dd86b228e51	Monthly Rent	rent	6000.00	2026-01-12	Maarif location rent
92b0995c-48e1-41d8-922f-2448becaa6fb	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly Rent	rent	8000.00	2026-01-13	Downtown location monthly rent
0eebcd1e-4155-4cbd-a4d9-5efe4184b6ed	00193ee1-a52b-4529-8f36-959c2fd3dd81	Electricity Bill	electricity	1200.00	2026-02-12	Monthly electricity
0776b04a-0e23-49f4-b0ce-8254bd8de852	00193ee1-a52b-4529-8f36-959c2fd3dd81	New Dumbbells Set	equipment	3500.00	2026-02-11	Set of rubber hex dumbbells 5-50kg
27db75c7-4774-4f1a-ad4c-1cdd8e91aabc	00193ee1-a52b-4529-8f36-959c2fd3dd81	Trainer Salary - Ahmed	salary	5000.00	2026-01-13	Personal trainer monthly salary
b6308afd-1bf4-4de2-9dbf-fde7b4a436bf	00193ee1-a52b-4529-8f36-959c2fd3dd81	AC Maintenance	maintenance	800.00	2026-02-13	Annual air conditioning service
96287ffd-3b99-4d1c-bde4-e20a7cf20ff1	690d6634-4043-4b7a-887a-5dd86b228e51	Monthly Rent	rent	6000.00	2026-01-13	Maarif location rent
bed3f6e8-a4c5-47d7-a1d2-9092e4b61b73	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly Rent	rent	8000.00	2026-01-13	Downtown location monthly rent
afd2a842-525b-4249-b652-008a2f135177	00193ee1-a52b-4529-8f36-959c2fd3dd81	Electricity Bill	electricity	1200.00	2026-02-12	Monthly electricity
cddc22e3-cc86-40a2-85c7-bc9408696950	00193ee1-a52b-4529-8f36-959c2fd3dd81	New Dumbbells Set	equipment	3500.00	2026-02-11	Set of rubber hex dumbbells 5-50kg
f02853db-c8f3-4ad2-b377-585b0246d8cb	00193ee1-a52b-4529-8f36-959c2fd3dd81	Trainer Salary - Ahmed	salary	5000.00	2026-01-13	Personal trainer monthly salary
5c889e68-bda6-433f-8a76-dbc3a1371b8a	00193ee1-a52b-4529-8f36-959c2fd3dd81	AC Maintenance	maintenance	800.00	2026-02-13	Annual air conditioning service
b94d8755-29f2-4ac8-bb2b-10bc3bb177d8	690d6634-4043-4b7a-887a-5dd86b228e51	Monthly Rent	rent	6000.00	2026-01-13	Maarif location rent
23e6cec9-4d14-4bc3-ba91-eb6aae2d04b2	00193ee1-a52b-4529-8f36-959c2fd3dd81	Test Rent Eq5d0F	rent	5000.00	2026-02-15	Monthly rent
\.


--
-- Data for Name: fixed_expenses; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.fixed_expenses (id, club_id, title, category, amount, description, is_active) FROM stdin;
49e6c2ef-8724-4ab6-a87e-0dd1bf27edc8	00193ee1-a52b-4529-8f36-959c2fd3dd81	Test Rent Eq5d0F	rent	5000.00	Monthly rent	t
\.


--
-- Data for Name: hik_devices; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.hik_devices (id, club_id, name, ip, port, username, password, is_active, role, door_no) FROM stdin;
\.


--
-- Data for Name: members; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.members (id, club_id, first_name, last_name, phone, cin, birth_date, registration_date, status, access_code, photo, gender, notes, balance, member_number, address, wa_sent_count, is_beginner, referred_by_id, referral_reward_applied) FROM stdin;
b3e67a88-576d-448f-bcad-3aa170ceda1b	00193ee1-a52b-4529-8f36-959c2fd3dd81	Amina	Chraibi	+212 664 444 444	BJ901234	2000-01-05	2026-02-13	inactive	AC003456	\N	\N	\N	0.00	9	\N	0	f	\N	f
1a5106bf-a183-4f75-8846-6a475823e6f0	690d6634-4043-4b7a-887a-5dd86b228e51	Karim	Idrissi	+212 665 555 555	BL567890	1993-09-18	2026-01-13	active	KI007890	\N	\N	\N	0.00	10	\N	0	f	\N	f
cb14b3dc-86c0-42f0-a0f1-085e583b361d	00193ee1-a52b-4529-8f36-959c2fd3dd81	Omar	Tazi	+212 663 333 333	BK345678	1990-11-10	2026-02-13	inactive	OT009012	\N	\N	\N	0.00	8	\N	0	f	\N	f
02f6867e-3203-4c0d-9a67-c5be549378de	00193ee1-a52b-4529-8f36-959c2fd3dd81	Youssef	Bennani	+212 661 111 111	BH123456	1995-03-15	2026-01-13	inactive	YB001234	\N	\N	\N	0.00	6	\N	0	f	\N	f
5f4a49a0-6e9e-420b-86e5-23edbb045ab0	00193ee1-a52b-4529-8f36-959c2fd3dd81	TestCredit	Member_1v380k	0600000000			2026-02-15	inactive	FC100		male		0.00	11		0	f	\N	f
1d52c7fe-8493-4cbd-b9eb-b248654ab3e2	00193ee1-a52b-4529-8f36-959c2fd3dd81	PhotoTest	User	0699999999	\N	\N	2026-02-20	inactive	FC102	data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAEsASwDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCcAI9BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//Z	\N	\N	0.00	13	\N	0	f	\N	f
bf984a0c-6786-4ad3-a818-d3680876aa47	00193ee1-a52b-4529-8f36-959c2fd3dd81	Fatima	El Amrani	+212 662 222 222	BE789012	1998-07-22	2026-01-13	inactive	FA005678	\N	\N	\N	0.00	7	\N	0	f	\N	f
d9485296-424c-48b4-8778-5ecb44b3cd8e	00193ee1-a52b-4529-8f36-959c2fd3dd81	TimeTest	Member_m6W8cP	0611111111			2026-02-15T02:21:05.682Z	inactive	FC101		male		0.00	12		0	f	\N	f
\.


--
-- Data for Name: packs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.packs (id, club_id, name, duration_days, price) FROM stdin;
0089fef2-8fce-447f-ba96-2e9a1f68ac69	00193ee1-a52b-4529-8f36-959c2fd3dd81	3 Months	90	500.00
e371c9fe-055e-4ccc-93d9-1f11b41dc69b	00193ee1-a52b-4529-8f36-959c2fd3dd81	Monthly	30	250.00
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.payments (id, club_id, subscription_id, member_id, amount, method, reference, comment, date, created_at) FROM stdin;
2056d5b2-bc29-421f-bdda-221148fc2693	00193ee1-a52b-4529-8f36-959c2fd3dd81	51857872-f448-4c66-a7cb-4fdfc932b600	02f6867e-3203-4c0d-9a67-c5be549378de	300.00	cash	\N	Full monthly payment	2026-01-13	2026-02-26 20:36:56.092908
0ea0ffc6-4b42-4a82-a286-cd4e6831d5fa	00193ee1-a52b-4529-8f36-959c2fd3dd81	caa88444-4411-486d-80b2-c539ffca65af	bf984a0c-6786-4ad3-a818-d3680876aa47	300.00	card	TXN-001	First installment	2026-01-13	2026-02-26 20:36:56.092908
645ab9dc-a15a-45e5-b794-94838b9edc59	00193ee1-a52b-4529-8f36-959c2fd3dd81	caa88444-4411-486d-80b2-c539ffca65af	bf984a0c-6786-4ad3-a818-d3680876aa47	200.00	cash	\N	Second installment	2026-02-12	2026-02-26 20:36:56.092908
e3364e8f-5d69-42aa-bc7d-f94da1bf714e	00193ee1-a52b-4529-8f36-959c2fd3dd81	1fc40e22-f50f-4834-895d-7b8344417705	cb14b3dc-86c0-42f0-a0f1-085e583b361d	300.00	transfer	VIR-2024-01	Bank transfer	2026-02-13	2026-02-26 20:36:56.092908
08c22b99-e8e8-4000-93c3-7647c6ef9043	690d6634-4043-4b7a-887a-5dd86b228e51	9aad7b9e-27dc-43e3-8b6b-22a8d855fb5e	1a5106bf-a183-4f75-8846-6a475823e6f0	1000.00	check	CHK-5500	First check	2026-01-13	2026-02-26 20:36:56.092908
eaf6f844-adf9-45da-898d-985a60bdb2ae	690d6634-4043-4b7a-887a-5dd86b228e51	9aad7b9e-27dc-43e3-8b6b-22a8d855fb5e	1a5106bf-a183-4f75-8846-6a475823e6f0	1000.00	cash	\N	Cash payment	2026-02-12	2026-02-26 20:36:56.092908
ca2b120f-2127-4769-9e36-85edb327d95c	00193ee1-a52b-4529-8f36-959c2fd3dd81	1fc40e22-f50f-4834-895d-7b8344417705	cb14b3dc-86c0-42f0-a0f1-085e583b361d	75.00	cash			2026-02-13	2026-02-26 20:36:56.092908
0c891d72-f3d2-4d4c-9f26-f44ed64b7383	00193ee1-a52b-4529-8f36-959c2fd3dd81	caa88444-4411-486d-80b2-c539ffca65af	bf984a0c-6786-4ad3-a818-d3680876aa47	300.00	cash			2026-02-14	2026-02-26 20:36:56.092908
a1584f81-a776-4b33-a1a4-0429e2a59b2b	00193ee1-a52b-4529-8f36-959c2fd3dd81	bae30390-3258-48fb-96a2-8f3c78dc6b37	5f4a49a0-6e9e-420b-86e5-23edbb045ab0	100.00	cash		Auto-created with subscription	2026-02-15	2026-02-26 20:36:56.092908
10222a84-aa6f-412b-bec1-b71626f667a3	00193ee1-a52b-4529-8f36-959c2fd3dd81	bae30390-3258-48fb-96a2-8f3c78dc6b37	5f4a49a0-6e9e-420b-86e5-23edbb045ab0	400.00	cash			2026-02-15	2026-02-26 20:36:56.092908
2268303e-a910-40a9-ad20-1403ead7bdb1	00193ee1-a52b-4529-8f36-959c2fd3dd81	85d264c3-6be2-478d-9939-38961b317500	d9485296-424c-48b4-8778-5ecb44b3cd8e	500.00	cash		Auto-created with subscription	2026-02-15	2026-02-26 20:36:56.092908
74c843af-9e52-4acc-8af9-af4b617ca8fd	00193ee1-a52b-4529-8f36-959c2fd3dd81	b7a817bc-f3c3-4353-a536-68c3b2a4e024	1d52c7fe-8493-4cbd-b9eb-b248654ab3e2	250.00	cash		Auto-created with subscription	2026-03-12	2026-03-12 22:44:50.65385
\.


--
-- Data for Name: subscriptions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.subscriptions (id, club_id, member_id, type, start_date, end_date, total_amount, paid_amount, status, is_renewal, is_trial_session, created_at, pack_id) FROM stdin;
51857872-f448-4c66-a7cb-4fdfc932b600	00193ee1-a52b-4529-8f36-959c2fd3dd81	02f6867e-3203-4c0d-9a67-c5be549378de	monthly	2026-01-13	2026-03-13	300.00	300.00	active	f	f	\N	\N
9aad7b9e-27dc-43e3-8b6b-22a8d855fb5e	690d6634-4043-4b7a-887a-5dd86b228e51	1a5106bf-a183-4f75-8846-6a475823e6f0	yearly	2026-01-13	2027-01-01	2500.00	2000.00	active	f	f	\N	\N
1fc40e22-f50f-4834-895d-7b8344417705	00193ee1-a52b-4529-8f36-959c2fd3dd81	cb14b3dc-86c0-42f0-a0f1-085e583b361d	monthly	2026-02-13	2026-03-13	300.00	375.00	active	f	f	\N	\N
caa88444-4411-486d-80b2-c539ffca65af	00193ee1-a52b-4529-8f36-959c2fd3dd81	bf984a0c-6786-4ad3-a818-d3680876aa47	3months	2026-01-13	2026-05-13	800.00	800.00	active	f	f	\N	\N
bae30390-3258-48fb-96a2-8f3c78dc6b37	00193ee1-a52b-4529-8f36-959c2fd3dd81	5f4a49a0-6e9e-420b-86e5-23edbb045ab0	3 Months	2026-02-15	2026-03-15	500.00	500.00	active	f	f	\N	\N
85d264c3-6be2-478d-9939-38961b317500	00193ee1-a52b-4529-8f36-959c2fd3dd81	d9485296-424c-48b4-8778-5ecb44b3cd8e	standard	2026-02-15T02:22:00.337Z	2026-05-16T02:22:00.337Z	500.00	500.00	active	f	f	2026-02-15T02:22:00.337Z	\N
b7a817bc-f3c3-4353-a536-68c3b2a4e024	00193ee1-a52b-4529-8f36-959c2fd3dd81	1d52c7fe-8493-4cbd-b9eb-b248654ab3e2	Monthly	2026-03-12	2026-04-12	250.00	250.00	active	f	f	2026-03-12T22:44:47.996Z	\N
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, username, password, display_name, role, permissions, created_at, club_id) FROM stdin;
762e1198-fc69-4620-b9db-7a382e35c2b5	admin	$2b$10$McCXMzxuPJFAltOt9lFO1.eWPYjHwoogfypsDxtGNbPXl8TvluKqO	Admin	admin	{dashboard,clubs,members,subscriptions,payments,expenses,agents}	2026-02-12 22:27:55.490787	\N
f178e966-66d3-42b5-ae5e-38e650b27b4d	teststaff	$2b$10$081tnpnVTipGb2XCJbjYnufR4Xa9gJRApY8VgF3iHTZiy9v2mSEPK	Test Staff	agent	{dashboard,members}	2026-02-12 22:39:02.016578	\N
70b9d2f2-b906-4a93-bc5a-da3c387f5a71	downtown_agent_test123	$2b$10$n1Vtt0W7m09C5j2qFuAy2.yKPr4NDp8//iPRwJfzPUOFqSVkRU3OK	Downtown Agent	agent	{dashboard}	2026-02-12 22:53:07.928298	00193ee1-a52b-4529-8f36-959c2fd3dd81
f92e0a61-c766-4b52-a3d3-890ad15dd1de	maarif_agent_test123	$2b$10$qJZIsR8y.6sqgMux9dagCunMVLcFIkQouDxPw9/ccq6s2kMl3EUBW	Maarif Agent	agent	{members}	2026-02-12 22:53:51.68582	690d6634-4043-4b7a-887a-5dd86b228e51
2e02c0e8-d1c4-43f9-8f89-310ba80c0c50	clubtest_agent_456	$2b$10$0soHVeXCmcO6pzMf/BgOju1/92aebX2ZY7cINPmC98rAxI7J5DFGG	Club Test Agent	agent	{dashboard,members}	2026-02-12 22:57:50.66693	00193ee1-a52b-4529-8f36-959c2fd3dd81
\.


--
-- Name: members_member_number_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.members_member_number_seq', 13, true);


--
-- Name: access_logs access_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_logs
    ADD CONSTRAINT access_logs_pkey PRIMARY KEY (id);


--
-- Name: clubs clubs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clubs
    ADD CONSTRAINT clubs_pkey PRIMARY KEY (id);


--
-- Name: daily_closures daily_closures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_closures
    ADD CONSTRAINT daily_closures_pkey PRIMARY KEY (id);


--
-- Name: expenses expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_pkey PRIMARY KEY (id);


--
-- Name: fixed_expenses fixed_expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixed_expenses
    ADD CONSTRAINT fixed_expenses_pkey PRIMARY KEY (id);


--
-- Name: hik_devices hik_devices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hik_devices
    ADD CONSTRAINT hik_devices_pkey PRIMARY KEY (id);


--
-- Name: members members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (id);


--
-- Name: packs packs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packs
    ADD CONSTRAINT packs_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_unique UNIQUE (username);


--
-- Name: access_logs_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX access_logs_club_id_idx ON public.access_logs USING btree (club_id);


--
-- Name: access_logs_member_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX access_logs_member_id_idx ON public.access_logs USING btree (member_id);


--
-- Name: access_logs_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX access_logs_time_idx ON public.access_logs USING btree (club_id, access_time);


--
-- Name: expenses_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX expenses_club_id_idx ON public.expenses USING btree (club_id);


--
-- Name: expenses_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX expenses_date_idx ON public.expenses USING btree (club_id, date);


--
-- Name: members_access_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX members_access_code_idx ON public.members USING btree (club_id, access_code);


--
-- Name: members_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX members_club_id_idx ON public.members USING btree (club_id);


--
-- Name: packs_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX packs_club_id_idx ON public.packs USING btree (club_id);


--
-- Name: payments_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payments_club_id_idx ON public.payments USING btree (club_id);


--
-- Name: payments_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payments_date_idx ON public.payments USING btree (club_id, date);


--
-- Name: payments_member_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payments_member_id_idx ON public.payments USING btree (member_id);


--
-- Name: subscriptions_club_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_club_id_idx ON public.subscriptions USING btree (club_id);


--
-- Name: subscriptions_end_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_end_date_idx ON public.subscriptions USING btree (club_id, end_date);


--
-- Name: subscriptions_member_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_member_id_idx ON public.subscriptions USING btree (member_id);


--
-- Name: access_logs access_logs_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_logs
    ADD CONSTRAINT access_logs_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: access_logs access_logs_member_id_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_logs
    ADD CONSTRAINT access_logs_member_id_members_id_fk FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- Name: daily_closures daily_closures_closed_by_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_closures
    ADD CONSTRAINT daily_closures_closed_by_users_id_fk FOREIGN KEY (closed_by) REFERENCES public.users(id);


--
-- Name: daily_closures daily_closures_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_closures
    ADD CONSTRAINT daily_closures_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: expenses expenses_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: fixed_expenses fixed_expenses_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixed_expenses
    ADD CONSTRAINT fixed_expenses_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: hik_devices hik_devices_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hik_devices
    ADD CONSTRAINT hik_devices_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: members members_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: packs packs_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packs
    ADD CONSTRAINT packs_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: payments payments_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: payments payments_member_id_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_member_id_members_id_fk FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- Name: payments payments_subscription_id_subscriptions_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_subscription_id_subscriptions_id_fk FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id);


--
-- Name: subscriptions subscriptions_club_id_clubs_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_club_id_clubs_id_fk FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: subscriptions subscriptions_member_id_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_member_id_members_id_fk FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- PostgreSQL database dump complete
--

\unrestrict hwHpIZn5SwpaRBBUkFIYyb8e8b1TcIGBbwTTWQnvDdOKaS9CNNg1kthaBLEie7T

