// Realistic sample data and helper generators for k6 load scenarios
export function generateApplicationPayload(
  index = 1,
  eventId = "evt-open-e2e-intake",
) {
  const padded = String((index % 9000000) + 1000000).padStart(7, "0");
  const mobile = `+88018${padded}1`;
  return {
    mobile,
    eventId,
    data: {
      name: `মাওলানা মো: ইমাম ${index}`,
      mobile: mobile,
      data: `আবেদন বিবরণী ${index}`,
      email: `imam.${index}@assunnah.org`,
      mosqueName: `বাইতুল মুকাররম শাখা মসজিদ ${index}`,
      districtId: "dist-dhaka",
      divisionId: "div-dhaka",
      upazilaId: "upz-mirpur",
      yearsExperience: 5 + (index % 15),
      education: "দাওরায়ে হাদিস",
      hasSmartPhone: true,
    },
  };
}

export function generateActivitySubmissionPayload(profileId = "prof-1") {
  // Valid JPEG image with variance for dHash verification
  const samplePhoto =
    "data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCADIAMgDASIAAhEBAxEB/8QAGQABAAMBAQAAAAAAAAAAAAAAAAMFBgcB/8QAMBABAAICAQEECAYDAQAAAAAAAAEDAgQRBQYhQXESFSIxUWKR0RMyUrHB4RQWYZL/xAAcAQEAAgIDAQAAAAAAAAAAAAAABQYEBwIDCAH/xAAyEQACAQICBgcJAQEAAAAAAAAAAQIDBAURBiExQVFxEmGBkaGx8AcTIiNCUsHR4TJy/9oADAMBAAIRAxEAPwCxAWYrwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAR7F9WtXNl9mNeEeOU8KrrvXaunRNVURZszH5fDHz+zE7m3fu2zZs2ZZ5eHPujyjwQeI43StG6cF0peC5/ovGjuhF1i0VcV37uk9j3vkuHW+xM1m52r165nHVqzun9WU+jH3VN3ajfzmfw4qrj/mPP7qIVitjN5Vf+8uWr+m0bLQvB7RJKipvjLX4bO5Ft/sXU+ef8iPL8PH7J6e1G/hMenFNkfNjx+yiHRHEruLzVSXezOqaN4TUXRlbQ7IpeWRs9LtXr2TGO1VnTP6sfaj7r/X2KtmuLKLMbMJ8cZ5ctT6e3fp2xZrWZYZePHunzjxS1ppFWg8rhdJcdj/RUsW9nNnXi54fJ05cHrj+148jp4puhddq6jEVWxFezx7vDLy+y5W23uKdzBVKTzRqLEMOuMNru3uo9GS9Zp70AHeYQAAAAAAAAAAAAAAU3aTq/q6iK6ZidmyO75Y+K12r8NbXsutnjDDGcpc03tqzc27L7Z9rOeePhHhCDxvEXaUvd038UvBcf0XjQjR2OLXTr3CzpU933PcuW99i3kOWU55TllMzlM8zM+LwFE2m+kklkgAAAAAAD3HKcMoyxmYyieYmPfDedm+r+sKJrumI2a47/AJo+LBJ9Has09uu+qfawnnj4x4wkcMv5WVVS+l7V63orek+j9PG7R08sqkdcX18OT39+46eI9a/DZ167qp5wzxjKEjYsZKSTWw85zhKnJwmsmtTAD6cQAAAAAAAAAAAM5212pr06tbGe+3L0svKP74+jGL3tlb6fV4w57q64j+f5UTXmM1nVvJ9Wru/p6J0Lso2mD0Ulrmuk+3Z4ZIAIstIAAAAAAAAAbPsVtfiaVutlPfVlzj5T/fP1aNhuxtvodXnDnusrmPpxP8Ny2BgdZ1bOOe7V67Dz5p1ZK0xio4rVNKXft8U2AEuVAAAAAAAAAAAADn/avn17sc/DHj/zCpXvbKr0Orxnx3WVxP07v4UTWuJRcbuon9z8z0vo3UVTCbaUfsiu5ZfgAMImwAAAAAAAAAtuynPr3X4+GXP/AJl0BhuxtXp9XnPjurrmfrxH8tyvGjkWrRt72/JGi/aPUU8WjFfTBLxk/AgBPlBAAAAAAAAAAAAznbXV/E06tnGO+rL0cvKf74+rGOpbNGGzr2U2xzhnjOMuab2rZp7dlFse1hPHPxjwlS9IrRwrK4WyW3mv4bq9nOLRr2ksPm/ipvNf8t/h+aIAFcNkAAAAAAAAE+jq2bm3XRVHtZzxz8I8ZcoRc5KMVm2ddWrCjCVSo8opZt8EjWditWa9K3Zyjvty4x8o/vn6NGj1qcNbXrpqjjDDGMYSNl2VurahGlwXjvPMuN4i8Tv6t29knq5LUvBIAMoiwAAAAAAAAAAACm7SdI9Y0RZTERs1x3fNFwXI6Li3hc03SqLUzNw7EK+G3Ebq3eUo+mn1M5VljOGU45RMZRPExPvh43vXehVdRibapivZiPzeGXn92J3NS/SumvZrywy8OfdPlPioGIYZVspfEs47n62HoHR/Se0xumvdvo1Fti9vZxXX35EACOLIAAAE+nqX7lsV61eWeXjx7o858HKMJTajFZtnXVqwowdSpJKK2t6kiHHGc8oxxiZymeIiPfLedm+kerqJsuiJ2bI7/lj4HQuhVdOiLbZizZ4/N4Y+X3XK5YPg7t37+v/AK3Lh/TS+mOmKxFOxsX8r6pfd1Lq8+W0AsZrkAAAAAAAAAAAAAAAACPYoq2K5rvrxswnwyjlIPjipLJ7DlCcqclODya3ozm52U17JnLVtzpn9OXtR91Td2X38Jn0Jpsj/mXH7tyImtgdnVefRy5esi22WnWMWiUXUU0vuWfjqfezn/8ArvU+eP8AHjz/ABMfunp7L7+f55prj5suf2bkY8dHLRPNuT7V+jPqe0fFprKMYLkn+ZMzml2U165jLatzun9OPsx91/r69WtXFdFeNeEeGMcJBK29lQtl8qKXn3lWxHG7/E3nd1XJcNi7lkvAAMoigAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//Z";
  return {
    activityCode: "CLEANUP_CAMPAIGN",
    description:
      "মসজিদ চত্বর ও অজুখানা পরিষ্কার-পরিচ্ছন্নতা কার্যক্রম সফলভাবে সম্পন্ন করা হয়েছে।",
    photos: [{ data: samplePhoto }],
  };
}

export function generateCampaignBatchPayload(count = 1000) {
  const recipients = [];
  for (let i = 1; i <= count; i++) {
    const padded = String(i).padStart(8, "0");
    recipients.push({
      mobile: `+88017${padded}`,
      message:
        "আস-সুন্নাহ ফাউন্ডেশন: সম্মানিত ইমাম সাহেব, আগামী জুমার খুতবার নির্দেশিকা প্রস্তুত রয়েছে।",
    });
  }
  return recipients;
}
