// Verified real Pune facility coordinates sourced from OpenStreetMap / Nominatim & official PMC hubs.
import type { FacilityCategory, NearbyFacility } from './nearbyFacilities';

export interface PuneFacilitySeed {
  id: string;
  name: string;
  category: Exclude<FacilityCategory, 'all'>;
  categoryLabel: string;
  area: string;
  lat: number;
  lon: number;
  wheelchair: string | null;
}

export const PUNE_FACILITIES_CATALOG: PuneFacilitySeed[] = [
  {
    "id": "pune-hospital-web-sassoon",
    "name": "Sassoon General Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Station Road, Agarkar Nagar, Pune",
    "lat": 18.5257,
    "lon": 73.8719,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-web-noble",
    "name": "Noble Hospital & Research Centre",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Magarpatta City Road, Hadapsar, Pune",
    "lat": 18.5177,
    "lon": 73.9274,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-web-vaishali",
    "name": "Vaishali Restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "FC Road, Shivajinagar, Pune",
    "lat": 18.520833,
    "lon": 73.841111,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-web-roopali",
    "name": "Roopali Restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "FC Road, Deccan Gymkhana, Pune",
    "lat": 18.521389,
    "lon": 73.841111,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-web-german-bakery",
    "name": "German Bakery",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "North Main Road, Koregaon Park, Pune",
    "lat": 18.539722,
    "lon": 73.8875,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-web-marzorin",
    "name": "Marzorin",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "MG Road, Camp, Pune",
    "lat": 18.5275,
    "lon": 73.879167,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-web-toit",
    "name": "Toit Pune",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "East Avenue, Kalyani Nagar, Pune",
    "lat": 18.553889,
    "lon": 73.905,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-pmc",
    "name": "PMC Building Public Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Congress House Road, Shivajinagar, Pune",
    "lat": 18.5196,
    "lon": 73.8554,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-modiganapati",
    "name": "Modi Ganapati Multi-Level Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Narayan Peth, Pune",
    "lat": 18.5148,
    "lon": 73.8521,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-shaniwarwada",
    "name": "Shaniwar Wada Public Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Shaniwar Peth, Pune",
    "lat": 18.5202,
    "lon": 73.8559,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-sarasbaug",
    "name": "Sarasbaug Parking Lot",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Sarasbaug, Swargate, Pune",
    "lat": 18.5022,
    "lon": 73.8535,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-camp",
    "name": "Tukaramsheth Shinde Parking Lot",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Camp, Pune Station Approach, Pune",
    "lat": 18.523,
    "lon": 73.8785,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-punestn",
    "name": "Pune Railway Station Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Pune Railway Station, Pune",
    "lat": 18.5289,
    "lon": 73.8743,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-swargate",
    "name": "Swargate Multimodal Hub Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Swargate, Pune",
    "lat": 18.4996,
    "lon": 73.8578,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-shivajinagar",
    "name": "Shivajinagar Station Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Shivajinagar, Pune",
    "lat": 18.5327,
    "lon": 73.8496,
    "wheelchair": null
  },
  {
    "id": "pune-parking-web-vanaz",
    "name": "Vanaz Metro Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Paud Road, Kothrud, Pune",
    "lat": 18.5085,
    "lon": 73.7932,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-web-punestn",
    "name": "Pune Station Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Pune Railway Station, Agarkar Nagar, Pune",
    "lat": 18.5289,
    "lon": 73.8743,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-web-shivajinagar",
    "name": "Shivajinagar Hub Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Shivajinagar Bus & Metro Stand, Pune",
    "lat": 18.5327,
    "lon": 73.8496,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-web-vanaz",
    "name": "Vanaz Metro Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Paud Road, Kothrud, Pune",
    "lat": 18.5085,
    "lon": 73.7932,
    "wheelchair": null
  },
  {
    "id": "pune-railway-web-vanaz",
    "name": "Vanaz Metro Station",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "Paud Road, Kothrud, Pune",
    "lat": 18.5085,
    "lon": 73.7932,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-v-7944584984",
    "name": "Ruby Hall Clinic",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Bund Garden Road, Somwar Peth, Pune",
    "lat": 18.532718,
    "lon": 73.877749,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-v-207872391",
    "name": "Deenanath Mangeshkar Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Maai Mangeshkar Path, Erandwane, Pune",
    "lat": 18.501854,
    "lon": 73.832798,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-v-331500153",
    "name": "Jehangir Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Bund Garden Road, Somwar Peth, Pune",
    "lat": 18.530344,
    "lon": 73.87665,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-v-215075307",
    "name": "KEM Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Jawaharlal Nehru Marg, Somwar Peth, Pune",
    "lat": 18.520149,
    "lon": 73.867025,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-v-218422372",
    "name": "Sahyadri Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Karve Road, Deccan Gymkhana, Pune",
    "lat": 18.512973,
    "lon": 73.839248,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-v-7226627619",
    "name": "Bharati Vidyapeeth Dental College and Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Mediacal College Road, Katraj, Pune",
    "lat": 18.457239,
    "lon": 73.855026,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-v-1410820103",
    "name": "Jupiter Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Pimple Nilakh Road, Baner, Pune",
    "lat": 18.565664,
    "lon": 73.786009,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-13644813722",
    "name": "Dr. Arundhati kale sidhaye's Vision Eye Center",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Paud Road, Karve Nagar, Pune",
    "lat": 18.508043,
    "lon": 73.805956,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-255661295",
    "name": "Sanjeevan Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Kashibai Amrutrao Khilare Path, Erandwane, Pune",
    "lat": 18.510011,
    "lon": 73.837042,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-5364499",
    "name": "Vinayak Hospital warje pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Warje Atul Nagar Road, Warje, Pune",
    "lat": 18.485684,
    "lon": 73.796739,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-1109153494",
    "name": "Krishna Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Paud Road, Erandwane, Pune",
    "lat": 18.509206,
    "lon": 73.81282,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-3238255107",
    "name": "Naik Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Jedhe Prasad Road, Guruwar Peth, Pune",
    "lat": 18.510288,
    "lon": 73.859469,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7079392093",
    "name": "Shreeyash Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Deccan Gymkhana Road, Deccan Gymkhana, Pune",
    "lat": 18.515567,
    "lon": 73.841867,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7076609422",
    "name": "Samarth Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Ganesh Path, Somwar Peth, Pune",
    "lat": 18.519523,
    "lon": 73.862059,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7213442686",
    "name": "Chatrapati Shivray Hospital Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Kn Studio Road, Ward 15, Pune",
    "lat": 18.562385,
    "lon": 73.89658,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7072638950",
    "name": "Pune City Eye Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Bund Garden Road, Somwar Peth, Pune",
    "lat": 18.529863,
    "lon": 73.876087,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7048871849",
    "name": "Purandare Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Shivaji Road, Swargate, Pune",
    "lat": 18.502292,
    "lon": 73.858665,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7045518177",
    "name": "Zenith Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Solapur Road, Pune",
    "lat": 18.502588,
    "lon": 73.92948,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7063805569",
    "name": "K. K. Hospital - Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Lane Number 6, Kharadi, Pune",
    "lat": 18.56263,
    "lon": 73.938148,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7043001890",
    "name": "Rakshak Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Lane Number 5, Kharadi, Pune",
    "lat": 18.562871,
    "lon": 73.937743,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7066505782",
    "name": "Lodha Hospital, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "2nd Service Road, Warje, Pune",
    "lat": 18.483365,
    "lon": 73.800407,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-1557337223",
    "name": "EKANSHI MULTISPECIALITY HOSPITAL",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Handewadi Road, Krushna Nagar, Pune",
    "lat": 18.472769,
    "lon": 73.931651,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7055062380",
    "name": "Vinod Memorial Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Sant Dyaneshwar Marg, Ward 3, Pune",
    "lat": 18.573212,
    "lon": 73.877472,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-10172977882",
    "name": "WEST VALLEY MULTISPECIALITY HOSPITAL PVT LTD",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Dhole Patil Road, Somwar Peth, Pune",
    "lat": 18.535143,
    "lon": 73.876532,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-8257680507",
    "name": "Sathe Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Paud Road, Karve Nagar, Pune",
    "lat": 18.506787,
    "lon": 73.803734,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-9215613545",
    "name": "Thite Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Nagar Road, Kharadi, Pune",
    "lat": 18.56293,
    "lon": 73.940015,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7649461751",
    "name": "Imax Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Nagar Road, Pune",
    "lat": 18.582959,
    "lon": 73.986471,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-8811048175",
    "name": "Morya Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Sinhagad Road, Vadgaon Budruk, Pune",
    "lat": 18.46439,
    "lon": 73.815313,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-10303969823",
    "name": "Namo Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Gangadham - Shatrunjay Road, Kondhwa, Pune",
    "lat": 18.45681,
    "lon": 73.878437,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7651453397",
    "name": "Jeevandhara Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Satara Road, Katraj, Pune",
    "lat": 18.449126,
    "lon": 73.857768,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-11993232411",
    "name": "Pulse Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Katraj - Dehu Road Bypass, Vadgaon Budruk, Pune",
    "lat": 18.459505,
    "lon": 73.823309,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-13594692099",
    "name": "Anuja Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Dhayari Road, Pune",
    "lat": 18.447759,
    "lon": 73.810635,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-8811062607",
    "name": "Care Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Nagar Road, Pune",
    "lat": 18.581328,
    "lon": 73.985162,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-820943382",
    "name": "Apple Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Paud Road, Pune",
    "lat": 18.498663,
    "lon": 73.737686,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-359926124",
    "name": "ADITYA BIRLA MULTISPECIALITY HOSPITAL",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Pimple Saudagar-Pimpri Link Road, Rahatani, Pune",
    "lat": 18.608121,
    "lon": 73.800842,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-359483734",
    "name": "SevaDharm Multispeciality Hospital",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "MIDC Road, Pune",
    "lat": 18.654749,
    "lon": 73.839819,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7043487688",
    "name": "Aditya Eye Clinic, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Mahatma Gandhi Marg, Pune Cantonment, Pune",
    "lat": 18.516034,
    "lon": 73.879237,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-10591562594",
    "name": "Sparsh Clinic",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Kondhwa Main Road, Kondhwa, Pune",
    "lat": 18.46292,
    "lon": 73.890023,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-13784314517",
    "name": "Healing Hands Clinic - Wanowrie, Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Salunkhe Vihar Road, Kondhwa, Pune",
    "lat": 18.481492,
    "lon": 73.901652,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-8257389306",
    "name": "Asian Ortho - Spine Clinic Aundh Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Cosmopolitan Lane, Aundh, Pune",
    "lat": 18.555359,
    "lon": 73.809525,
    "wheelchair": null
  },
  {
    "id": "pune-hospital-7052829258",
    "name": "Jeevan Sadhana Clinic - Pune",
    "category": "hospital",
    "categoryLabel": "Hospital",
    "area": "Karve Road, Erandwane, Pune",
    "lat": 18.505219,
    "lon": 73.82402,
    "wheelchair": null
  },
  {
    "id": "pune-medical-2036734415",
    "name": "Apollo Pharmacy (Fatima Nagar)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Solapur Road, Fatima Nagar, Pune",
    "lat": 18.506394,
    "lon": 73.899074,
    "wheelchair": null
  },
  {
    "id": "pune-medical-1534401106",
    "name": "Apollo Pharmacy (Erandwane)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Dr. Ketkar Path, Erandwane, Pune",
    "lat": 18.517157,
    "lon": 73.833949,
    "wheelchair": null
  },
  {
    "id": "pune-medical-10013273577",
    "name": "Apollo pharmacy (Vishal Nagar)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Wakad Road, Vishal Nagar, Pune",
    "lat": 18.588622,
    "lon": 73.781998,
    "wheelchair": null
  },
  {
    "id": "pune-medical-13920500451",
    "name": "Apollo Pharmacy (Baner)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
    "lat": 18.564435,
    "lon": 73.775043,
    "wheelchair": null
  },
  {
    "id": "pune-medical-11088744073",
    "name": "Apollo Pharmacy (Aundh)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Ramchandra Gayakwad Path, Aundh, Pune",
    "lat": 18.560209,
    "lon": 73.804741,
    "wheelchair": null
  },
  {
    "id": "pune-medical-6201856569",
    "name": "Apollo Pharmacy (Somwar Peth)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Rajarshi Shahu Maharaj Path, Somwar Peth, Pune",
    "lat": 18.535777,
    "lon": 73.876245,
    "wheelchair": null
  },
  {
    "id": "pune-medical-14023876018",
    "name": "Apollo Pharmacy (Ghorpuri)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "North Main Road, Ghorpuri, Pune",
    "lat": 18.539398,
    "lon": 73.89862,
    "wheelchair": null
  },
  {
    "id": "pune-medical-9924598652",
    "name": "Apollo Pharmacy (Wakad)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Rambhau Kalate path, Wakad, Pune",
    "lat": 18.596196,
    "lon": 73.772089,
    "wheelchair": null
  },
  {
    "id": "pune-medical-1278124757",
    "name": "Wellness Forever (road)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "road, Pune",
    "lat": 18.590605,
    "lon": 73.967224,
    "wheelchair": null
  },
  {
    "id": "pune-medical-13762832051",
    "name": "Wellness Forever (Baner)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
    "lat": 18.558509,
    "lon": 73.792299,
    "wheelchair": null
  },
  {
    "id": "pune-medical-11561312661",
    "name": "Wellness Forever (Aundh)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Nagras Road, Aundh, Pune",
    "lat": 18.56556,
    "lon": 73.806352,
    "wheelchair": null
  },
  {
    "id": "pune-medical-6131097699",
    "name": "Wellness Forever (Aundh)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "ITI Road, Aundh, Pune",
    "lat": 18.560365,
    "lon": 73.809374,
    "wheelchair": null
  },
  {
    "id": "pune-medical-9865456988",
    "name": "Wellness Forever (More Wasti)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Spine Road, More Wasti, Pune",
    "lat": 18.665243,
    "lon": 73.807968,
    "wheelchair": null
  },
  {
    "id": "pune-medical-11140231596",
    "name": "Wellness Forever (Nigdi)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Svatantryaveer Savarkar Path, Nigdi, Pune",
    "lat": 18.655553,
    "lon": 73.773441,
    "wheelchair": null
  },
  {
    "id": "pune-medical-11508100532",
    "name": "Wellness Forever (Shinde Wasti MIDC Road)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Shinde Wasti MIDC Road, Pune",
    "lat": 18.648231,
    "lon": 73.751075,
    "wheelchair": null
  },
  {
    "id": "pune-medical-10743366796",
    "name": "Wellness forever (Pimple Saudagar)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Rahatani Road, Pimple Saudagar, Pune",
    "lat": 18.595618,
    "lon": 73.788104,
    "wheelchair": null
  },
  {
    "id": "pune-medical-10599713020",
    "name": "Wellness Forever (Blue Ridge Town)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Blue Ridge Road, Blue Ridge Town, Pune",
    "lat": 18.579794,
    "lon": 73.735898,
    "wheelchair": null
  },
  {
    "id": "pune-medical-9864913917",
    "name": "Wellness Forever (Wakad)",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Rambhau Kalate path, Wakad, Pune",
    "lat": 18.595558,
    "lon": 73.768883,
    "wheelchair": null
  },
  {
    "id": "pune-medical-1346027626",
    "name": "Platinum Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Pancard Club Road, Baner, Pune",
    "lat": 18.558572,
    "lon": 73.777643,
    "wheelchair": null
  },
  {
    "id": "pune-medical-359570259",
    "name": "AIMS Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "AIMS Road, Aundh, Pune",
    "lat": 18.562883,
    "lon": 73.810535,
    "wheelchair": null
  },
  {
    "id": "pune-medical-9256642040",
    "name": "Apple medical store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Uttamnagar road, Bavdhan Budruk, Pune",
    "lat": 18.52199,
    "lon": 73.765509,
    "wheelchair": null
  },
  {
    "id": "pune-medical-13380877933",
    "name": "Mauli Genric Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Ganesh Nagar Road Bopkhel Road, Ganesh Nagar, Pune",
    "lat": 18.588387,
    "lon": 73.862447,
    "wheelchair": null
  },
  {
    "id": "pune-medical-13380880733",
    "name": "Girnar Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Mudaliar Road, Somwar Peth, Pune",
    "lat": 18.520313,
    "lon": 73.864194,
    "wheelchair": null
  },
  {
    "id": "pune-medical-11811102805",
    "name": "Maa Bhawani Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Mundhwa Road, Mundhwa, Pune",
    "lat": 18.533821,
    "lon": 73.929992,
    "wheelchair": null
  },
  {
    "id": "pune-medical-5818757668",
    "name": "Prime Medical General Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Samartha Path, Karve Nagar, Pune",
    "lat": 18.492998,
    "lon": 73.825634,
    "wheelchair": null
  },
  {
    "id": "pune-medical-12040210202",
    "name": "R K Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Pancard Club Road, Baner, Pune",
    "lat": 18.559186,
    "lon": 73.779255,
    "wheelchair": null
  },
  {
    "id": "pune-medical-5589982094",
    "name": "Shridutt Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Wakad Road, Vishal Nagar, Pune",
    "lat": 18.587837,
    "lon": 73.78408,
    "wheelchair": null
  },
  {
    "id": "pune-medical-359537135",
    "name": "Hirai Sitai Medical store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Hinjawadi Road, Wakad Chowk, Pune",
    "lat": 18.589819,
    "lon": 73.751778,
    "wheelchair": null
  },
  {
    "id": "pune-medical-10690004202",
    "name": "Wellness Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Ravet Village Road, Nigdi, Pune",
    "lat": 18.643642,
    "lon": 73.753979,
    "wheelchair": null
  },
  {
    "id": "pune-medical-10586157632",
    "name": "Shivsai Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
    "lat": 18.657489,
    "lon": 73.722353,
    "wheelchair": null
  },
  {
    "id": "pune-medical-10790276614",
    "name": "Prime medical and general store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Sakhare Vasti Road, Hinjawadi, Pune",
    "lat": 18.590439,
    "lon": 73.740689,
    "wheelchair": null
  },
  {
    "id": "pune-medical-10660530642",
    "name": "Smart Care Medical Store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Rajyog Colony Road, Nigdi, Pune",
    "lat": 18.644332,
    "lon": 73.757041,
    "wheelchair": null
  },
  {
    "id": "pune-medical-13404196986",
    "name": "Shivsai Medical & General store",
    "category": "medical",
    "categoryLabel": "Medical Facility",
    "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
    "lat": 18.658068,
    "lon": 73.721516,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-v-1385293492",
    "name": "Sulabh Shauchalaya Sankul",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Congress Bhavan Path, Mangalwar Peth, Pune",
    "lat": 18.523169,
    "lon": 73.854766,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-v-13429998538",
    "name": "Swargate Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
    "lat": 18.499977,
    "lon": 73.859029,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-v-53272975",
    "name": "Sarasbaug Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Swargate, Pune",
    "lat": 18.500495,
    "lon": 73.852904,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-v-7944584962",
    "name": "Sambhaji Park Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Shaniwar Peth, Pune",
    "lat": 18.520666,
    "lon": 73.847215,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-v-1145089204",
    "name": "Shaniwar Wada Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Shivaji Road, Kasba Peth, Pune",
    "lat": 18.519383,
    "lon": 73.855357,
    "wheelchair": null
  },
  {
    "id": "pune-restroom-v-1030015753",
    "name": "Kamala Nehru Park Public Restroom",
    "category": "restroom",
    "categoryLabel": "Restroom",
    "area": "Deccan Gymkhana, Pune",
    "lat": 18.517196,
    "lon": 73.834846,
    "wheelchair": null
  },
  {
    "id": "pune-parking-v-217431357",
    "name": "Jangli Maharaj Path Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Jangli Maharaj Path, Deccan Gymkhana, Pune",
    "lat": 18.519123,
    "lon": 73.845096,
    "wheelchair": null
  },
  {
    "id": "pune-parking-v-2273971079",
    "name": "FC Road Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Gopal Krushna Gokhale Path, Deccan Gymkhana, Pune",
    "lat": 18.522094,
    "lon": 73.841219,
    "wheelchair": null
  },
  {
    "id": "pune-parking-v-169256025",
    "name": "Phoenix Avenue of Stars Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Viman Nagar Road, Ward 12, Pune",
    "lat": 18.562043,
    "lon": 73.916663,
    "wheelchair": null
  },
  {
    "id": "pune-parking-v-168423947",
    "name": "Kumar Pacific Mall Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Jagannath Shankarsheth Marg, Mukund Nagar, Pune",
    "lat": 18.501249,
    "lon": 73.872373,
    "wheelchair": null
  },
  {
    "id": "pune-parking-v-5351394",
    "name": "Westend Mall Parking",
    "category": "parking",
    "categoryLabel": "Parking Area",
    "area": "Mahadji Shinde Marg, Aundh, Pune",
    "lat": 18.561655,
    "lon": 73.806819,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-v-11370975969",
    "name": "Durvankur Dining Hall",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Lokmanya Tilak Marg, Navi Peth, Pune",
    "lat": 18.51069,
    "lon": 73.846116,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-v-2858176025",
    "name": "Sujata Mastani",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Ravjimama Kondhakar Path, Shukrawar Peth, Pune",
    "lat": 18.511737,
    "lon": 73.852053,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-v-1796901377",
    "name": "Malaka Spice",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Lane 5, Ghorpuri, Pune",
    "lat": 18.537433,
    "lon": 73.897337,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-v-2836383187",
    "name": "Barbeque Nation",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Palace View Road, Kalyani Nagar, Pune",
    "lat": 18.552494,
    "lon": 73.899794,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-v-2604377962",
    "name": "Mainland China",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Bharatiya Vidyabhavan Marg, Model Colony, Pune",
    "lat": 18.531427,
    "lon": 73.829361,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-2432216824",
    "name": "Four Seasons Restaurant & Bar",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Narayandas Nagindas Gandhi Path, Erandwane, Pune",
    "lat": 18.503674,
    "lon": 73.821561,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-14092938401",
    "name": "Flaverse multicuisine restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Gandhibhavan Road, Karve Nagar, Pune",
    "lat": 18.495451,
    "lon": 73.811371,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-5031488748",
    "name": "Sudit Su's Chinese Restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Lane 3, Karve Nagar, Pune",
    "lat": 18.49517,
    "lon": 73.812367,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-14002239530",
    "name": "Acai Kothrud",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Uttamchand Mukunddas Gandhi Path, Karve Nagar, Pune",
    "lat": 18.498898,
    "lon": 73.820676,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-3961482061",
    "name": "Toscano Pune Koregaon Park",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "South Main Road, Ghorpuri, Pune",
    "lat": 18.532986,
    "lon": 73.896817,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-11744761288",
    "name": "Effingut Koregaon Park",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Lane Number 9, Ghorpuri, Pune",
    "lat": 18.534032,
    "lon": 73.898504,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-1229627983",
    "name": "The White House Restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Aundh-Baner Link Road, Aundh, Pune",
    "lat": 18.565356,
    "lon": 73.799087,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-12871485519",
    "name": "Signature Bar and Restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Popatrao Nathuji Kalamkar Path, Baner, Pune",
    "lat": 18.564484,
    "lon": 73.783165,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-2384119753",
    "name": "Hotel Nilayam Family Restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
    "lat": 18.559645,
    "lon": 73.790038,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-359809508",
    "name": "Green Park Restaurant",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
    "lat": 18.550926,
    "lon": 73.804056,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-13598173720",
    "name": "Sindh Colony Baner Road",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
    "lat": 18.54813,
    "lon": 73.814582,
    "wheelchair": null
  },
  {
    "id": "pune-restaurant-13629200606",
    "name": "Vrundavan Restaurant And SK Mutton Khanaval",
    "category": "restaurant",
    "categoryLabel": "Restaurant",
    "area": "Hadapsar - Manjari Road, Gopalpatti, Pune",
    "lat": 18.504459,
    "lon": 73.955445,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-359811033",
    "name": "Comics and Bricks Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "North Main Road, Ghorpuri, Pune",
    "lat": 18.539578,
    "lon": 73.897543,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11733843877",
    "name": "The Burger Barn Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Lane Number 6/1, Ghorpuri, Pune",
    "lat": 18.53762,
    "lon": 73.898815,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-10117710443",
    "name": "Naughty Angel Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Lane 8, Ghorpuri, Pune",
    "lat": 18.536462,
    "lon": 73.899591,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-13955727790",
    "name": "Amato Dessert Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Lane No 7, Ghorpuri, Pune",
    "lat": 18.537472,
    "lon": 73.899912,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11726905574",
    "name": "Grandmama's Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "South Main Road, Ghorpuri, Pune",
    "lat": 18.532968,
    "lon": 73.897863,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-10704253285",
    "name": "Stories cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "South Main Road, Ghorpuri, Pune",
    "lat": 18.532871,
    "lon": 73.895533,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-3964005611",
    "name": "Yogi Tree Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "A Lane, Ghorpuri, Pune",
    "lat": 18.541253,
    "lon": 73.887653,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11726884922",
    "name": "Casa Del Queso - Cafe & Cheese House",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "South Main Road, Ghorpuri, Pune",
    "lat": 18.532764,
    "lon": 73.897535,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-14023892170",
    "name": "Wildbean Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "North Main Road, Ghorpuri, Pune",
    "lat": 18.539217,
    "lon": 73.897658,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-14023883938",
    "name": "The Voyage Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "North Main Road, Ghorpuri, Pune",
    "lat": 18.539503,
    "lon": 73.897604,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-667287796",
    "name": "Cafe Coffee Day (Ghorpuri)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "North Main Road, Ghorpuri, Pune",
    "lat": 18.539582,
    "lon": 73.887042,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-479980729",
    "name": "Waari Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Pu. Bha. Bhave Path, Erandwane, Pune",
    "lat": 18.506404,
    "lon": 73.821082,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-12176140939",
    "name": "Durga Cafe (Warje)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Shrikant Thackeray Path, Warje, Pune",
    "lat": 18.496783,
    "lon": 73.802281,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-6258988969",
    "name": "Cafe Delight",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Vishwashanti Marg, Erandwane, Pune",
    "lat": 18.515133,
    "lon": 73.81543,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-2527611870",
    "name": "Cafe Eastwood",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Kothrud, Karve Nagar, Pune",
    "lat": 18.498718,
    "lon": 73.819327,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-2785802454",
    "name": "cafe durga (Erandwane)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Vishwashanti Marg, Erandwane, Pune",
    "lat": 18.515505,
    "lon": 73.815502,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-14092921601",
    "name": "Cafe Ashlight",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Lane 10, Karve Nagar, Pune",
    "lat": 18.495658,
    "lon": 73.810489,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-14092906801",
    "name": "Durga cafe (Karve Nagar)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Gandhibhavan Road, Karve Nagar, Pune",
    "lat": 18.495462,
    "lon": 73.810266,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-9128906269",
    "name": "Cafe Coffee Day (Bavdhan)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Lane 10, Bavdhan, Pune",
    "lat": 18.50845,
    "lon": 73.795336,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-6258913000",
    "name": "Community cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Rambaug Colony Road, Erandwane, Pune",
    "lat": 18.510903,
    "lon": 73.81554,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-5832220035",
    "name": "Cafe Coffee Day (Bavdhan)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Paud Road, Bavdhan, Pune",
    "lat": 18.50811,
    "lon": 73.78846,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-2512756388",
    "name": "Chaat Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "G. A. Kulkarni Path, Erandwane, Pune",
    "lat": 18.501322,
    "lon": 73.822182,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-2561173081",
    "name": "Cafe Durga (Erandwane)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Pu. Bha. Bhave Path, Erandwane, Pune",
    "lat": 18.506024,
    "lon": 73.817776,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-1563305285",
    "name": "Cafe Cofee Day",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Paud Road, Bavdhan, Pune",
    "lat": 18.508647,
    "lon": 73.789635,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-2785784969",
    "name": "Cafe Coffee Day (Erandwane)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Vishwashanti Marg, Erandwane, Pune",
    "lat": 18.513701,
    "lon": 73.815541,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-9229782583",
    "name": "The Brown Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Gandhibhavan Marg, Warje, Pune",
    "lat": 18.500938,
    "lon": 73.80481,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-2183569906",
    "name": "Cafe Coffee Day (Viman Nagar)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Viman Nagar Road, Viman Nagar, Pune",
    "lat": 18.565787,
    "lon": 73.918066,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-1245776667",
    "name": "durga cafe (Baner)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Baner Street, Baner, Pune",
    "lat": 18.551534,
    "lon": 73.768569,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11832252036",
    "name": "Pagdandi Books Chai Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Baner-Pashan Link Road, Pashan, Pune",
    "lat": 18.552191,
    "lon": 73.793118,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-12483985301",
    "name": "Cafe Peiskos",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Baner-Pashan Link Road, Baner, Pune",
    "lat": 18.548522,
    "lon": 73.791046,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11546228263",
    "name": "Madras Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Aundh-Baner Link Road, Aundh, Pune",
    "lat": 18.565367,
    "lon": 73.80051,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-10044086761",
    "name": "Cafe Durga (Baner)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Baner-Pashan Link Road, Baner, Pune",
    "lat": 18.552337,
    "lon": 73.794005,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-13920500478",
    "name": "Kerala Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
    "lat": 18.563941,
    "lon": 73.780105,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-3987038638",
    "name": "Pagdandi cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Baner-Pashan Link Road, Pashan, Pune",
    "lat": 18.552322,
    "lon": 73.793164,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-5846549317",
    "name": "Chota Bite by Cafe Goodluck",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Baner-Pashan Link Road, Baner, Pune",
    "lat": 18.552317,
    "lon": 73.793829,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-13598173698",
    "name": "Flipside Cafe & Bar",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
    "lat": 18.559076,
    "lon": 73.791372,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11276113478",
    "name": "White Bells Bakers & Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Pimple Nilakh Road, Baner, Pune",
    "lat": 18.564863,
    "lon": 73.786544,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-14333208301",
    "name": "Crazy Cheesy Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
    "lat": 18.552155,
    "lon": 73.804028,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11111744793",
    "name": "Aromas Cafe & Bistro",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
    "lat": 18.554722,
    "lon": 73.800054,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11576645324",
    "name": "K.K's Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Sus Road, Sus Gaon, Pune",
    "lat": 18.555327,
    "lon": 73.764118,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-12484073402",
    "name": "Cafe Durga (Pashan)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Pashan-Sus Road, Pashan, Pune",
    "lat": 18.544454,
    "lon": 73.782053,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-3983902182",
    "name": "Bhau's Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Pashan-Sus Road, Pashan, Pune",
    "lat": 18.544066,
    "lon": 73.781674,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-12101659688",
    "name": "Revive Social Rooftop Cafe & Lounge",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Ramchandra Gayakwad Path, Aundh, Pune",
    "lat": 18.560427,
    "lon": 73.808052,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-9263465723",
    "name": "Marshall's Book Cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "University Road, Aundh, Pune",
    "lat": 18.563562,
    "lon": 73.812309,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-6199355630",
    "name": "Cafe Coffee Day (Aundh)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Lane No. 6, Aundh, Pune",
    "lat": 18.555856,
    "lon": 73.809409,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-6130921999",
    "name": "Nosh Cafe and Kichen",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Shankarao Gaikwad Path, Aundh, Pune",
    "lat": 18.553307,
    "lon": 73.807381,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-6130922009",
    "name": "Cafe Coffee Day (Aundh)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Shankarao Gaikwad Path, Aundh, Pune",
    "lat": 18.554607,
    "lon": 73.80474,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-10044086791",
    "name": "Cafe Durga (Aundh)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "KVP Sapatnekar Marg, Aundh, Pune",
    "lat": 18.555825,
    "lon": 73.808741,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-6130921997",
    "name": "Cafe Old Skool",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Shankarao Gaikwad Path, Aundh, Pune",
    "lat": 18.553277,
    "lon": 73.807513,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-10250076202",
    "name": "Cafe Starboy",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Shankarao Gaikwad Path, Aundh, Pune",
    "lat": 18.553312,
    "lon": 73.80718,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-12378582777",
    "name": "the chefs way cafe",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Breman Chowk - Khadki Bazar Road, Aundh, Pune",
    "lat": 18.562683,
    "lon": 73.8318,
    "wheelchair": null
  },
  {
    "id": "pune-cafe-11061383054",
    "name": "Cafe Durga (Aundh)",
    "category": "cafe",
    "categoryLabel": "Cafe",
    "area": "Shrimant Mahadji Shinde Pul, Aundh, Pune",
    "lat": 18.567104,
    "lon": 73.807722,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2049539520",
    "name": "SBI ATM (Model Colony)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Senapati Bapat Marg, Model Colony, Pune",
    "lat": 18.525523,
    "lon": 73.829549,
    "wheelchair": null
  },
  {
    "id": "pune-atm-14335224954",
    "name": "SBI ATM (Narayan Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Narsimha Chintaman Kelkar Marg, Narayan Peth, Pune",
    "lat": 18.51626,
    "lon": 73.848443,
    "wheelchair": null
  },
  {
    "id": "pune-atm-5796441162",
    "name": "SBI ATM (Karve Nagar)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Samartha Path, Karve Nagar, Pune",
    "lat": 18.492736,
    "lon": 73.825042,
    "wheelchair": null
  },
  {
    "id": "pune-atm-11329207923",
    "name": "SBI ATM (Shivane)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Sinhagad Road, Shivane, Pune",
    "lat": 18.452467,
    "lon": 73.79335,
    "wheelchair": null
  },
  {
    "id": "pune-atm-10593791966",
    "name": "HDFC ATM (Wanawadi)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Kondhwa Main Road, Wanawadi, Pune",
    "lat": 18.471508,
    "lon": 73.889216,
    "wheelchair": null
  },
  {
    "id": "pune-atm-10603256433",
    "name": "ICICI atm (Gahunje - Mukai Chowk Kiwale - Ravet Road)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
    "lat": 18.657558,
    "lon": 73.722539,
    "wheelchair": null
  },
  {
    "id": "pune-atm-1911012777",
    "name": "Axis Bank (Ganesh Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Kasturba Gandhi Road, Ganesh Peth, Pune",
    "lat": 18.515268,
    "lon": 73.865917,
    "wheelchair": null
  },
  {
    "id": "pune-atm-5122330523",
    "name": "Axis Bank (Narayan Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Bajirao Road, Narayan Peth, Pune",
    "lat": 18.515786,
    "lon": 73.853848,
    "wheelchair": null
  },
  {
    "id": "pune-atm-1911011471",
    "name": "Axis Bank (Ganesh Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Maharana Pratapsinh Marg, Ganesh Peth, Pune",
    "lat": 18.513774,
    "lon": 73.861734,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2183587172",
    "name": "Axis Bank (Kharadi)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Lane No 5., Kharadi, Pune",
    "lat": 18.561879,
    "lon": 73.930822,
    "wheelchair": null
  },
  {
    "id": "pune-atm-6184010097",
    "name": "Axis Bank (Ghorpuri)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "North Main Road, Ghorpuri, Pune",
    "lat": 18.539789,
    "lon": 73.892277,
    "wheelchair": null
  },
  {
    "id": "pune-atm-13920500384",
    "name": "Axis Bank (Baner)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Balewadi Gaon Road, Baner, Pune",
    "lat": 18.566864,
    "lon": 73.782324,
    "wheelchair": null
  },
  {
    "id": "pune-atm-6130922015",
    "name": "Axis Bank (Aundh)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Shankarao Gaikwad Path, Aundh, Pune",
    "lat": 18.557601,
    "lon": 73.8044,
    "wheelchair": null
  },
  {
    "id": "pune-atm-10692811456",
    "name": "AXIS Bank (Balewadi)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Samarth Lane, Balewadi, Pune",
    "lat": 18.574089,
    "lon": 73.773884,
    "wheelchair": null
  },
  {
    "id": "pune-atm-10692796478",
    "name": "Axis Bank (Baner)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
    "lat": 18.568006,
    "lon": 73.769886,
    "wheelchair": null
  },
  {
    "id": "pune-atm-10747814972",
    "name": "Axis Bank (Dhanori)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Khese Park Road, Dhanori, Pune",
    "lat": 18.59054,
    "lon": 73.906273,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2428955600",
    "name": "Axis Bank (Model Colony)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Gokhale Road, Model Colony, Pune",
    "lat": 18.533908,
    "lon": 73.833708,
    "wheelchair": null
  },
  {
    "id": "pune-atm-3750410210",
    "name": "Axis Bank (Manik Baug)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Sinhagad Road, Manik Baug, Pune",
    "lat": 18.47798,
    "lon": 73.824048,
    "wheelchair": null
  },
  {
    "id": "pune-atm-5554773708",
    "name": "Axis Bank (Shivajinagar)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Shivajinagar Railway Station Road, Shivajinagar, Pune",
    "lat": 18.532271,
    "lon": 73.849237,
    "wheelchair": null
  },
  {
    "id": "pune-atm-4677974490",
    "name": "Axis Bank (Narayan Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Appasaheb Bhagwat Path, Narayan Peth, Pune",
    "lat": 18.516442,
    "lon": 73.850014,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2428952229",
    "name": "Axis Bank (Model Colony)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Sqn Ldr Sureshchandra Bhagwat Marg, Model Colony, Pune",
    "lat": 18.530024,
    "lon": 73.83652,
    "wheelchair": null
  },
  {
    "id": "pune-atm-234754530",
    "name": "Bank of Maharashtra (Model Colony)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Lakaki Road, Model Colony, Pune",
    "lat": 18.530234,
    "lon": 73.837602,
    "wheelchair": null
  },
  {
    "id": "pune-atm-360458832",
    "name": "Bank of Maharashtra (Sahakar Nagar)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Swami Vivekanand Marg, Sahakar Nagar, Pune",
    "lat": 18.480696,
    "lon": 73.860992,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2801564593",
    "name": "Bank of Maharashtra (Karve Nagar)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Karve Road, Karve Nagar, Pune",
    "lat": 18.501598,
    "lon": 73.815275,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2858176018",
    "name": "Bank of Maharashtra (Shukrawar Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Bajirao Road, Shukrawar Peth, Pune",
    "lat": 18.513697,
    "lon": 73.853945,
    "wheelchair": null
  },
  {
    "id": "pune-atm-3379398637",
    "name": "Bank of Maharashtra (Erandwane)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Dr. Ketkar Path, Erandwane, Pune",
    "lat": 18.516075,
    "lon": 73.834129,
    "wheelchair": null
  },
  {
    "id": "pune-atm-4909016329",
    "name": "Bank of Maharashtra (Aundh)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "University Road, Aundh, Pune",
    "lat": 18.555019,
    "lon": 73.823019,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2207888045",
    "name": "Bank of Maharashtra (Navi Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Lalbahadur Shashtri Marg, Navi Peth, Pune",
    "lat": 18.508124,
    "lon": 73.843897,
    "wheelchair": null
  },
  {
    "id": "pune-atm-6111132444",
    "name": "Bank of Maharashtra (Aundh)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Sanghvi Kesari Road, Aundh, Pune",
    "lat": 18.560462,
    "lon": 73.812708,
    "wheelchair": null
  },
  {
    "id": "pune-atm-6201856576",
    "name": "Bank of Maharashtra (Somwar Peth)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Dhole Patil Road, Somwar Peth, Pune",
    "lat": 18.534757,
    "lon": 73.876114,
    "wheelchair": null
  },
  {
    "id": "pune-atm-1762149649",
    "name": "Bank of Maharashtra (Shelke Nagar)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Narhe Road, Shelke Nagar, Pune",
    "lat": 18.453982,
    "lon": 73.820721,
    "wheelchair": null
  },
  {
    "id": "pune-atm-13633132632",
    "name": "Bank of Maharashtra (Karve Nagar)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Samartha Path, Karve Nagar, Pune",
    "lat": 18.495374,
    "lon": 73.826026,
    "wheelchair": null
  },
  {
    "id": "pune-atm-1311585649",
    "name": "Bank of Maharashtra (Manik Baug)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Sinhagad Road, Manik Baug, Pune",
    "lat": 18.478832,
    "lon": 73.824041,
    "wheelchair": null
  },
  {
    "id": "pune-atm-2432102257",
    "name": "Bank of Maharashtra (Erandwane)",
    "category": "atm",
    "categoryLabel": "ATM / Bank",
    "area": "Karve Road, Erandwane, Pune",
    "lat": 18.50293,
    "lon": 73.81819,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-11292638607",
    "name": "Lagad Mala PMPML Bus Stop",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Sinhagad Road, Vadgaon Budruk, Pune",
    "lat": 18.458005,
    "lon": 73.807948,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-10766095482",
    "name": "Kolhewadi / CWPRS Main Gate PMPML Bus Stop",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Sinhagad Road, Pune",
    "lat": 18.444625,
    "lon": 73.78517,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-10766095483",
    "name": "Kirkatwadi PMPML Bus Stop",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Sinhagad Road, Pune",
    "lat": 18.446301,
    "lon": 73.78889,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-678693424",
    "name": "Swargate PMPML Depot",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Jagannath Shankarsheth Marg, Swargate, Pune",
    "lat": 18.500393,
    "lon": 73.861338,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-13429998538",
    "name": "Swargate",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
    "lat": 18.499977,
    "lon": 73.859029,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-817474247",
    "name": "Swargate MSRTC Bus Stand",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
    "lat": 18.499942,
    "lon": 73.858905,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-817474249",
    "name": "Swargate MSRTC Bus Stand-2",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
    "lat": 18.499514,
    "lon": 73.859714,
    "wheelchair": null
  },
  {
    "id": "pune-bus_stop-13556651712",
    "name": "Katraj",
    "category": "bus_stop",
    "categoryLabel": "Bus Stop",
    "area": "Satara Road, Katraj, Pune",
    "lat": 18.446762,
    "lon": 73.859075,
    "wheelchair": null
  },
  {
    "id": "pune-railway_station-1494691943",
    "name": "Pune Railway Station",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "Raja Bahadur Mill Marg, Mangalwar Peth, Pune",
    "lat": 18.529759,
    "lon": 73.872409,
    "wheelchair": null
  },
  {
    "id": "pune-railway_station-151720281",
    "name": "Pune Railway Station",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "Somwar Peth, Pune",
    "lat": 18.52783,
    "lon": 73.868777,
    "wheelchair": null
  },
  {
    "id": "pune-railway_station-7813253122",
    "name": "Pune Railway Station",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "His Highness The Prince Aga Khan Marg, Somwar Peth, Pune",
    "lat": 18.528552,
    "lon": 73.874969,
    "wheelchair": null
  },
  {
    "id": "pune-railway_station-11097527713",
    "name": "Pune Railway Station",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "Raja Bahadur Mill Marg, Mangalwar Peth, Pune",
    "lat": 18.529723,
    "lon": 73.872597,
    "wheelchair": null
  },
  {
    "id": "pune-railway_station-763549837",
    "name": "Shivajinagar",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "Shivajinagar Railway Station Road, Shivajinagar, Pune",
    "lat": 18.532591,
    "lon": 73.851311,
    "wheelchair": null
  },
  {
    "id": "pune-railway_station-7944584959",
    "name": "Shivajinagar",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "Ganeshkhind Road, Shivajinagar, Pune",
    "lat": 18.53043,
    "lon": 73.848715,
    "wheelchair": null
  },
  {
    "id": "pune-railway_station-1458968079",
    "name": "Kasba Peth Metro Station",
    "category": "railway_station",
    "categoryLabel": "Railway Station",
    "area": "Agarwal Marg, Kasba Peth, Pune",
    "lat": 18.521323,
    "lon": 73.859513,
    "wheelchair": null
  },
  {
    "id": "pune-public_building-5257379222",
    "name": "Model Colony Post Office",
    "category": "public_building",
    "categoryLabel": "Public Building",
    "area": "Mamasaheb Chitale Path, Model Colony, Pune",
    "lat": 18.52887,
    "lon": 73.838152,
    "wheelchair": null
  },
  {
    "id": "pune-public_building-672223102",
    "name": "Pune General Post Office",
    "category": "public_building",
    "categoryLabel": "Public Building",
    "area": "Sadhu Vaswani Path, Somwar Peth, Pune",
    "lat": 18.522932,
    "lon": 73.87565,
    "wheelchair": null
  },
  {
    "id": "pune-public_building-885040321",
    "name": "A.R.S Inamdar Public library",
    "category": "public_building",
    "categoryLabel": "Public Building",
    "area": "Jagannath Shankarsheth Marg, Pune Cantonment, Pune",
    "lat": 18.50311,
    "lon": 73.877267,
    "wheelchair": null
  },
  {
    "id": "pune-public_building-11832252044",
    "name": "A.R.S. Inamdar Public Library",
    "category": "public_building",
    "categoryLabel": "Public Building",
    "area": "Castellino Marg, Pune Cantonment, Pune",
    "lat": 18.505454,
    "lon": 73.878071,
    "wheelchair": null
  }
];

export function isInPuneRegion(lat: number, lon: number): boolean {
  return lat >= 18.39 && lat <= 18.70 && lon >= 73.68 && lon <= 74.01;
}

function haversineMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

const ESSENTIAL_CATEGORIES: Array<Exclude<FacilityCategory, 'all'>> = [
  'hospital',
  'medical',
  'restroom',
  'parking',
  'restaurant',
  'cafe',
  'atm',
];

export function findNearestPuneFacilities(
  origin: { lat: number; lon: number },
  category: FacilityCategory = 'all',
  radiusMeters = 5000,
  limit = 25,
): NearbyFacility[] {
  if (!isInPuneRegion(origin.lat, origin.lon)) return [];

  const scored = PUNE_FACILITIES_CATALOG
    .filter((entry) => category === 'all' || entry.category === category)
    .map((entry) => {
      const dist = haversineMeters(origin.lat, origin.lon, entry.lat, entry.lon);
      return {
        ...entry,
        distanceMeters: dist,
        estimatedWalkMinutes: Math.max(1, Math.round(dist / 78)),
      };
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  const withinRadius = scored.filter((item) => item.distanceMeters <= radiusMeters);
  if (category === 'all') {
    // Guarantee the closest match from each essential category (hospital, medical, restroom, parking, food, cafe, atm)
    const picked = new Map<string, NearbyFacility>();
    for (const cat of ESSENTIAL_CATEGORIES) {
      const closest = scored.find((item) => item.category === cat && item.distanceMeters <= 12000);
      if (closest) picked.set(closest.id, closest);
    }
    for (const item of withinRadius) {
      if (picked.size >= limit) break;
      if (!picked.has(item.id)) picked.set(item.id, item);
    }
    if (picked.size < Math.min(10, limit)) {
      for (const item of scored) {
        if (picked.size >= Math.min(12, limit)) break;
        if (!picked.has(item.id) && item.distanceMeters <= 12000) picked.set(item.id, item);
      }
    }
    return Array.from(picked.values()).sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, limit);
  }

  if (withinRadius.length >= 3) {
    return withinRadius.slice(0, limit);
  }
  // If fewer than 3 inside initial radius, still suggest the closest verified Pune options within 12 km
  const expanded = scored.filter((item) => item.distanceMeters <= 12000);
  return (expanded.length > 0 ? expanded : scored.slice(0, 3)).slice(0, limit);
}
